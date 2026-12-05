'use client';

import { useActionState } from 'react';
import {
  bootstrapFirstAdminAction,
  signInAction,
  type AuthFormState,
} from './actions';

const initialState: AuthFormState = { error: null };

export function LoginForm({ isBootstrapMode }: { readonly isBootstrapMode: boolean }) {
  const [state, formAction, isPending] = useActionState(
    isBootstrapMode ? bootstrapFirstAdminAction : signInAction,
    initialState,
  );

  return (
    <form action={formAction} className="mt-6 space-y-4">
      {isBootstrapMode && (
        <div>
          <label htmlFor="name" className="block text-xs font-semibold uppercase tracking-wider text-muted">
            Nombre del administrador inicial
          </label>
          <input
            id="name"
            name="name"
            type="text"
            required
            autoComplete="name"
            placeholder="Ej. Administración"
            className="input-precise mt-1.5"
          />
        </div>
      )}

      <div>
        <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wider text-muted">
          Correo electrónico
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="admin@ejemplo.cr"
          className="input-precise mt-1.5"
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wider text-muted">
          Contraseña
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete={isBootstrapMode ? 'new-password' : 'current-password'}
          placeholder="Mínimo 8 caracteres"
          className="input-precise mt-1.5"
        />
      </div>

      {state.error && (
        <div
          role="alert"
          className="rounded-[var(--input-radius)] border border-danger-border bg-danger-bg px-3.5 py-2.5 text-sm text-danger-fg"
        >
          {state.error}
        </div>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="btn-island btn-island-primary w-full disabled:opacity-60"
      >
        {isPending
          ? 'Procesando...'
          : isBootstrapMode
            ? 'Crear administrador inicial y entrar'
            : 'Iniciar sesión'}
      </button>
    </form>
  );
}
