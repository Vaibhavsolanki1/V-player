import { Router } from 'express';
import { z } from 'zod';
import {
  getWindowsMediaSessions,
  selectPreferredSession,
  sendWindowsMediaCommand,
} from '../services/windowsMedia.js';

export const mediaRouter = Router();

const commandSchema = z.object({
  command: z.enum(['toggle', 'play', 'pause', 'next', 'previous', 'seek']),
  positionSeconds: z.number().min(0).optional(),
  sessionId: z.string().optional(),
  preferred: z.string().optional(),
});

mediaRouter.get('/now-playing', async (request, response) => {
  const preferred =
    typeof request.query.preferred === 'string' ? request.query.preferred : undefined;
  const sessionId =
    typeof request.query.sessionId === 'string' ? request.query.sessionId : undefined;

  const sessions = await getWindowsMediaSessions();
  const activeSession = selectPreferredSession(sessions, preferred, sessionId);

  response.json({
    supported: process.platform === 'win32',
    sessions,
    activeSession,
  });
});

mediaRouter.post('/command', async (request, response) => {
  const parsed = commandSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      error: 'INVALID_COMMAND',
      message: parsed.error.issues[0]?.message ?? 'Invalid media command payload.',
    });
    return;
  }

  const result = await sendWindowsMediaCommand(parsed.data);
  if (!result.ok) {
    response.status(400).json({ error: 'COMMAND_FAILED', message: result.message });
    return;
  }

  response.json({ ok: true, message: result.message });
});

