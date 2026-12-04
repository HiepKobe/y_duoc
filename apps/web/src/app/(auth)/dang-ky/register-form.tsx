'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema, type RegisterInput } from '@yduoc/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { PASSWORD_HINT } from '@/components/auth/password-policy';
import { FormAlert } from '@/components/form/form-alert';
import { applyServerErrors } from '@/components/form/server-errors';
import { TextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/lib/auth/auth-context';

export function RegisterForm() {
  const { register } = useAuth();
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await register(values);
      router.replace('/dang-nhap?da-dang-ky=1');
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, ['fullName', 'email', 'password']));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError ? <FormAlert kind="error">{formError}</FormAlert> : null}
      <FieldGroup>
        <TextField
          id="reg-name"
          label="Họ và tên"
          autoComplete="name"
          registration={form.register('fullName')}
          error={errors.fullName}
        />
        <TextField
          id="reg-email"
          label="Email"
          type="email"
          autoComplete="email"
          inputMode="email"
          registration={form.register('email')}
          error={errors.email}
        />
        <TextField
          id="reg-password"
          label="Mật khẩu"
          type="password"
          autoComplete="new-password"
          description={PASSWORD_HINT}
          registration={form.register('password')}
          error={errors.password}
        />
      </FieldGroup>
      <Button type="submit" className="h-10 w-full" disabled={isSubmitting}>
        {isSubmitting ? <Spinner aria-hidden /> : null}
        {isSubmitting ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
      </Button>
    </form>
  );
}
