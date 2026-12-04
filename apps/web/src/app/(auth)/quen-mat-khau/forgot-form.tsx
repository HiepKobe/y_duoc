'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@yduoc/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormAlert } from '@/components/form/form-alert';
import { applyServerErrors } from '@/components/form/server-errors';
import { TextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { apiData } from '@/lib/api-client';

export function ForgotForm() {
  const [done, setDone] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const res = await apiData<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: values,
        anonymous: true,
      });
      setDone(res.message);
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, ['email']));
    }
  });

  if (done) return <FormAlert kind="success">{done}</FormAlert>;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError ? <FormAlert kind="error">{formError}</FormAlert> : null}
      <TextField
        id="forgot-email"
        label="Email đã đăng ký"
        type="email"
        autoComplete="email"
        inputMode="email"
        registration={form.register('email')}
        error={errors.email}
      />
      <Button type="submit" className="h-10 w-full" disabled={isSubmitting}>
        {isSubmitting ? <Spinner aria-hidden /> : null}
        Gửi hướng dẫn đặt lại
      </Button>
    </form>
  );
}
