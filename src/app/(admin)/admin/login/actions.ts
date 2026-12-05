'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { auth } from '@/core/auth';
import { hasAnyRegisteredAdmin } from '@/core/auth/session';

export interface AuthFormState {
  error: string | null;
}

const loginSchema = z.object({
  email: z.string().trim().email('Ingresa un correo electrónico válido.'),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.'),
});

const bootstrapSchema = loginSchema.extend({
  name: z.string().trim().min(2, 'Ingresa el nombre del administrador.'),
});

export async function signInAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Credenciales inválidas.' };
  }

  try {
    await auth.api.signInEmail({
      body: {
        email: parsed.data.email,
        password: parsed.data.password,
      },
      headers: await headers(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No fue posible iniciar sesión.';
    return { error: message };
  }

  redirect('/admin');
}

export async function bootstrapFirstAdminAction(
  _prevState: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const alreadyHasAdmin = await hasAnyRegisteredAdmin();
  if (alreadyHasAdmin) {
    return {
      error: 'Ya existe un administrador registrado. Inicia sesión con tus credenciales.',
    };
  }

  const parsed = bootstrapSchema.safeParse({
    name: formData.get('name'),
    email: formData.get('email'),
    password: formData.get('password'),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Datos de registro inválidos.' };
  }

  try {
    await auth.api.signUpEmail({
      body: {
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
      },
      headers: await headers(),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'No fue posible crear el administrador inicial.';
    return { error: message };
  }

  redirect('/admin');
}
