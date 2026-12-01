import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export type MediaSourceKind = 'apple' | 'echo' | 'other';

export interface WindowsMediaSession {
  id: string;
  source: MediaSourceKind;
  appName: string;
  title: string;
  artist: string;
  album: string;
  durationSeconds: number;
  positionSeconds: number;
  isPlaying: boolean;
  artworkUrl: string | null;
  canPlay: boolean;
  canPause: boolean;
  canSkipNext: boolean;
  canSkipPrevious: boolean;
  canSeek: boolean;
}

export type MediaCommand = 'toggle' | 'play' | 'pause' | 'next' | 'previous' | 'seek';

function classifySource(appId: string): { source: MediaSourceKind; appName: string } {
  const lower = appId.toLowerCase();
  if (lower.includes('applemusic') || lower.includes('apple.music') || lower.includes('itunes')) {
    return { source: 'apple', appName: 'Apple Music' };
  }
  if (lower.includes('echo')) {
    return { source: 'echo', appName: 'Echo Music' };
  }
  if (lower.includes('spotify')) {
    return { source: 'other', appName: 'Spotify' };
  }
  if (lower.includes('brave')) {
    return { source: 'other', appName: 'Brave' };
  }
  if (lower.includes('chrome')) {
    return { source: 'other', appName: 'Chrome' };
  }
  if (lower.includes('msedge') || lower.includes('edge')) {
    return { source: 'other', appName: 'Edge' };
  }
  const clean = appId.split('!')[0]?.split('.').pop() || appId;
  return { source: 'other', appName: clean || 'Desktop Player' };
}

function runPowerShell(script: string): Promise<string> {
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  return execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded],
    { timeout: 6000, maxBuffer: 4 * 1024 * 1024 },
  ).then((res) => res.stdout.trim());
}

const QUERY_SCRIPT = `
$ErrorActionPreference = 'Stop'
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType=WindowsRuntime] | Out-Null
Add-Type -AssemblyName System.Runtime.WindowsRuntime

$asTask1 = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Await-WinRT($op, $type) {
  $asTask1.MakeGenericMethod($type).Invoke($null, @($op)).GetAwaiter().GetResult()
}

$mgr = Await-WinRT ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$sessions = $mgr.GetSessions()
$items = @()

foreach ($s in $sessions) {
  try {
    $props = Await-WinRT ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    $pb = $s.GetPlaybackInfo()
    $tl = $s.GetTimelineProperties()
    $ctrl = $pb.Controls

    $art = $null
    if ($props.Thumbnail -ne $null) {
      try {
        $stream = Await-WinRT ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
        $size = [uint32]$stream.Size
        if ($size -gt 0 -and $size -lt 2097152) {
          $reader = [Windows.Storage.Streams.DataReader]::new($stream.GetInputStreamAt(0))
          Await-WinRT ($reader.LoadAsync($size)) ([uint32]) | Out-Null
          $bytes = New-Object byte[] $size
          $reader.ReadBytes($bytes)
          $mime = if ($stream.ContentType) { $stream.ContentType } else { 'image/jpeg' }
          $art = 'data:' + $mime + ';base64,' + [Convert]::ToBase64String($bytes)
          $reader.Dispose()
        }
        $stream.Dispose()
      } catch {}
    }

    $items += [PSCustomObject]@{
      id = $s.SourceAppUserModelId
      title = if ($props.Title) { $props.Title } else { 'Unknown Track' }
      artist = if ($props.Artist) { $props.Artist } elseif ($props.AlbumArtist) { $props.AlbumArtist } else { 'Unknown Artist' }
      album = if ($props.AlbumTitle) { $props.AlbumTitle } else { 'Desktop Media' }
      durationSeconds = [Math]::Max(0, [Math]::Round($tl.EndTime.TotalSeconds, 2))
      positionSeconds = [Math]::Max(0, [Math]::Round($tl.Position.TotalSeconds, 2))
      isPlaying = ($pb.PlaybackStatus.ToString() -eq 'Playing')
      artworkUrl = $art
      canPlay = [bool]$ctrl.IsPlayEnabled
      canPause = [bool]$ctrl.IsPauseEnabled
      canSkipNext = [bool]$ctrl.IsNextEnabled
      canSkipPrevious = [bool]$ctrl.IsPreviousEnabled
      canSeek = [bool]$ctrl.IsPlaybackPositionEnabled
    }
  } catch {}
}

if ($items.Count -eq 0) {
  '[]'
} else {
  ConvertTo-Json -InputObject @($items) -Compress -Depth 4
}
`;

let inFlightQuery: Promise<WindowsMediaSession[]> | null = null;
let lastCachedSessions: WindowsMediaSession[] = [];
let lastCacheTimestamp = 0;

export async function getWindowsMediaSessions(): Promise<WindowsMediaSession[]> {
  if (process.platform !== 'win32') {
    return [];
  }

  const now = Date.now();
  if (now - lastCacheTimestamp < 900) {
    return lastCachedSessions;
  }

  if (inFlightQuery) {
    return inFlightQuery;
  }

  inFlightQuery = (async () => {
    try {
      const stdout = await runPowerShell(QUERY_SCRIPT);
      if (!stdout) return [];
      const parsed = JSON.parse(stdout) as Array<Omit<WindowsMediaSession, 'source' | 'appName'>>;
      const mapped = (Array.isArray(parsed) ? parsed : [parsed]).map((item) => {
        const { source, appName } = classifySource(item.id || '');
        return {
          ...item,
          source,
          appName,
        };
      });
      lastCachedSessions = mapped;
      lastCacheTimestamp = Date.now();
      return mapped;
    } catch {
      return lastCachedSessions;
    } finally {
      inFlightQuery = null;
    }
  })();

  return inFlightQuery;
}

export function selectPreferredSession(
  sessions: WindowsMediaSession[],
  preferred?: string,
  sessionId?: string,
): WindowsMediaSession | null {
  if (sessions.length === 0) return null;

  if (sessionId) {
    const exact = sessions.find((s) => s.id === sessionId);
    if (exact) return exact;
  }

  if (preferred === 'apple' || preferred === 'echo') {
    const matching = sessions.filter((s) => s.source === preferred);
    if (matching.length > 0) {
      return matching.find((s) => s.isPlaying) ?? matching[0];
    }
  }

  const playingPreferred = sessions.find(
    (s) => s.isPlaying && (s.source === 'apple' || s.source === 'echo'),
  );
  if (playingPreferred) return playingPreferred;

  const anyPlaying = sessions.find((s) => s.isPlaying);
  return anyPlaying ?? sessions[0];
}

export async function sendWindowsMediaCommand(options: {
  command: MediaCommand;
  positionSeconds?: number;
  sessionId?: string;
  preferred?: string;
}): Promise<{ ok: boolean; message: string }> {
  if (process.platform !== 'win32') {
    return { ok: false, message: 'Windows media control is only available on Windows PC.' };
  }

  const sessions = await getWindowsMediaSessions();
  const target = selectPreferredSession(sessions, options.preferred, options.sessionId);
  if (!target) {
    return { ok: false, message: 'No active desktop media session found.' };
  }

  const escapedId = target.id.replace(/'/g, "''");
  const posTicks = Math.max(0, Math.round((options.positionSeconds ?? 0) * 10_000_000));

  const actionLine = (() => {
    switch (options.command) {
      case 'toggle':
        return '$ok = Await-WinRT ($target.TryTogglePlayPauseAsync()) ([bool])';
      case 'play':
        return '$ok = Await-WinRT ($target.TryPlayAsync()) ([bool])';
      case 'pause':
        return '$ok = Await-WinRT ($target.TryPauseAsync()) ([bool])';
      case 'next':
        return '$ok = Await-WinRT ($target.TrySkipNextAsync()) ([bool])';
      case 'previous':
        return '$ok = Await-WinRT ($target.TrySkipPreviousAsync()) ([bool])';
      case 'seek':
        return `$ok = Await-WinRT ($target.TryChangePlaybackPositionAsync([int64]${posTicks})) ([bool])`;
    }
  })();

  const cmdScript = `
$ErrorActionPreference = 'Stop'
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime] | Out-Null
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask1 = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Await-WinRT($op, $type) {
  $asTask1.MakeGenericMethod($type).Invoke($null, @($op)).GetAwaiter().GetResult()
}
$mgr = Await-WinRT ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$target = $mgr.GetSessions() | Where-Object { $_.SourceAppUserModelId -eq '${escapedId}' } | Select-Object -First 1
if ($target -eq $null) { Write-Output 'NOT_FOUND'; exit 0 }
${actionLine}
if ($ok) { Write-Output 'OK' } else { Write-Output 'REJECTED' }
`;

  try {
    const out = await runPowerShell(cmdScript);
    lastCacheTimestamp = 0; // force fresh poll after command
    if (out.includes('OK')) {
      return { ok: true, message: `Sent ${options.command} to ${target.appName}.` };
    }
    return { ok: false, message: `${target.appName} declined command (${out || 'unknown'}).` };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Failed to control desktop media session.',
    };
  }
}

