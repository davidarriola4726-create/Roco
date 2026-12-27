import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Eye, EyeOff, Lock, Shield, User } from 'lucide-react';
import { useRoco } from '../context/RocoContext';
import { ROUTE_CREDENTIALS } from '../services/routeAuth';
import { RocoHeaderBanner } from '../components/RocoHeaderBanner';

export function LoginView() {
  const { dataset, login } = useRoco();
  const [username, setUsername] = useState('Administrador');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [showDirectory, setShowDirectory] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = login(username, password);
    if (!res.ok) {
      setError(res.error || 'No se pudo iniciar sesión.');
    }
  };

  const handleQuickSelectAccount = (accountName: string) => {
    setUsername(accountName);
    setPassword('');
    setError('');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Centered official header image */}
      <header className="sticky top-0 z-40 w-full m-0 p-0 bg-slate-50">
        <RocoHeaderBanner />
      </header>

      <div className="flex-1 flex items-center justify-center p-5 sm:p-8">
        <div className="w-full max-w-md">
          <div className="bg-white border border-slate-200 rounded-2xl p-7 sm:p-9 space-y-6 shadow-sm">
            <div className="text-center space-y-1">
              <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">
                Iniciar sesión
              </h2>
              <p className="text-xs text-slate-500">
                Ingresa con tu usuario de ruta o como Administrador.
              </p>
            </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Usuario
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    setError('');
                  }}
                  placeholder="Administrador o Ruta 1 ... Ruta 12"
                  autoComplete="username"
                  list="roco-accounts"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  required
                />
                <datalist id="roco-accounts">
                  <option value="Administrador" />
                  {ROUTE_CREDENTIALS.map((c) => (
                    <option key={c.routeId} value={c.username} />
                  ))}
                </datalist>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setError('');
                  }}
                  placeholder="Ingresa tu contraseña"
                  autoComplete="current-password"
                  className="w-full pl-10 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 font-mono placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p
                role="alert"
                className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
            >
              Ingresar al sistema
            </button>
          </form>

          {/* Quick Account Picker (populates username only, password still required) */}
          <div className="pt-4 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Selección rápida de usuario</span>
              <button
                type="button"
                onClick={() => setShowDirectory((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                {showDirectory ? 'Ocultar rutas' : 'Ver las 12 rutas'}
                {showDirectory ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleQuickSelectAccount('Administrador')}
              className={`w-full flex items-center justify-between px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                username.toLowerCase() === 'administrador'
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span className="inline-flex items-center gap-2 font-semibold">
                <Shield className="w-3.5 h-3.5" />
                Administrador
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                PIN: {dataset.settings.adminPin || '1234'}
              </span>
            </button>

            {showDirectory && (
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {ROUTE_CREDENTIALS.map((cred) => {
                  const active = username.toLowerCase() === cred.username.toLowerCase();
                  return (
                    <button
                      key={cred.routeId}
                      type="button"
                      onClick={() => handleQuickSelectAccount(cred.username)}
                      className={`px-2 py-1.5 rounded-md border text-xs font-medium transition-colors text-center ${
                        active
                          ? 'border-blue-600 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {cred.username}
                    </button>
                  );
                })}
              </div>
            )}

            <p className="text-[11px] text-slate-500 leading-relaxed pt-1 text-center">
              Acceso por ruta: <span className="font-mono text-slate-700">Ruta 1</span> …{' '}
              <span className="font-mono text-slate-700">Ruta 12</span> con su clave asignada (ej.{' '}
              <span className="font-mono text-slate-700">Ruta1MYG</span>).
            </p>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
