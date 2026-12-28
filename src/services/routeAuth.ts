import { AuthSession } from '../types/roco';

export const SESSION_STORAGE_KEY = 'sistema_roco_session_v1';

export interface RouteCredential {
  routeId: number;
  username: string; // "Ruta 1" .. "Ruta 12"
  password: string; // "Ruta1MYG" .. "Ruta12MYG"
}

export const ROUTE_CREDENTIALS: RouteCredential[] = Array.from({ length: 12 }, (_, idx) => {
  const n = idx + 1;
  return {
    routeId: n,
    username: `Ruta ${n}`,
    password: `Ruta${n}MYG`,
  };
});

/**
 * Validates credentials against the 12 individual route accounts or Administrator.
 * Structured cleanly so it can be replaced later by Firebase Authentication.
 */
export function authenticateUser(
  rawUsername: string,
  rawPassword: string,
  adminPin: string
): { ok: true; session: AuthSession } | { ok: false; error: string } {
  const userInput = rawUsername.trim();
  const passInput = rawPassword.trim();

  if (!userInput || !passInput) {
    return { ok: false, error: 'Ingresa tu usuario y contraseña.' };
  }

  const normalizedUser = userInput.toLowerCase().replace(/\s+/g, ' ');

  // Administrator login
  if (normalizedUser === 'administrador' || normalizedUser === 'admin') {
    const validAdminPass = adminPin?.trim() || 'ROCO 2026';
    if (passInput !== validAdminPass) {
      return { ok: false, error: 'Contraseña de Administrador incorrecta.' };
    }
    return {
      ok: true,
      session: {
        role: 'admin',
        username: 'Administrador',
        loggedInAt: new Date().toISOString(),
      },
    };
  }

  // Route 1..12 individual login (matches "Ruta 1" or "Ruta1" case-insensitively)
  const compactUser = normalizedUser.replace(/\s+/g, '');
  const matched = ROUTE_CREDENTIALS.find(
    (c) =>
      c.username.toLowerCase() === normalizedUser ||
      c.username.toLowerCase().replace(/\s+/g, '') === compactUser
  );

  if (!matched) {
    return {
      ok: false,
      error: 'Usuario no válido. Usa "Administrador" o "Ruta 1" hasta "Ruta 12".',
    };
  }

  if (passInput !== matched.password) {
    return {
      ok: false,
      error: `Contraseña incorrecta para ${matched.username}.`,
    };
  }

  return {
    ok: true,
    session: {
      role: 'vendedor',
      username: matched.username,
      routeId: matched.routeId,
      routeName: matched.username,
      loggedInAt: new Date().toISOString(),
    },
  };
}

export function loadStoredSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!parsed || !parsed.role || !parsed.username) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: AuthSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage issues
  }
}
