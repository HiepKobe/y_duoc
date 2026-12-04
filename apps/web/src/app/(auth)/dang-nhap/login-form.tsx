'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginInput } from '@yduoc/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormAlert } from '@/components/form/form-alert';
import { applyServerErrors } from '@/components/form/server-errors';
import { TextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/lib/auth/auth-context';
import { safeNextPath } from '@/lib/safe-redirect';

export function LoginForm() {
  const { login } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const { errors, isSubmitting } = form.formState;
  const registered = params.get('da-dang-ky') === '1';
  const resetDone = params.get('da-dat-lai') === '1';

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const me = await login(values);
      const fallback = me.permissions.includes('dashboard:read') ? '/admin' : '/tai-khoan';
      router.replace(safeNextPath(params.get('next'), fallback));
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, ['email', 'password']));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {registered ? (
        <FormAlert kind="success">Đăng ký thành công. Mời bạn đăng nhập.</FormAlert>
      ) : null}
      {resetDone ? (
        <FormAlert kind="success">Đã đặt lại mật khẩu. Đăng nhập bằng mật khẩu mới.</FormAlert>
      ) : null}
      {formError ? <FormAlert kind="error">{formError}</FormAlert> : null}
      <FieldGroup>
        <TextField
          id="login-email"
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          registration={form.register('email')}
          error={errors.email}
        />
        <TextField
          id="login-password"
          label="Mật khẩu"
          type="password"
          autoComplete="current-password"
          registration={form.register('password')}
          error={errors.password}
        />
      </FieldGroup>
      <div className="flex justify-end text-sm">
        <Link href="/quen-mat-khau" className="text-primary hover:underline">
          Quên mật khẩu?
        </Link>
      </div>
      <Button type="submit" className="h-10 w-full" disabled={isSubmitting}>
        {isSubmitting ? <Spinner aria-hidden /> : null}
        {isSubmitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
      </Button>
    </form>
  );
}
