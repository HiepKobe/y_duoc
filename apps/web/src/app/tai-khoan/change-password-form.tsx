'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { passwordSchema, type AccessTokenResponse } from '@yduoc/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { PASSWORD_HINT } from '@/components/auth/password-policy';
import { FormAlert } from '@/components/form/form-alert';
import { applyServerErrors } from '@/components/form/server-errors';
import { TextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { apiData } from '@/lib/api-client';
import { useAuth } from '@/lib/auth/auth-context';

const formSchema = z
  .object({
    currentPassword: z.string().min(1, 'Nhập mật khẩu hiện tại').max(128),
    newPassword: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    path: ['newPassword'],
    message: 'Mật khẩu mới phải khác mật khẩu hiện tại',
  })
  .refine((v) => v.newPassword === v.confirm, {
    path: ['confirm'],
    message: 'Mật khẩu nhập lại không khớp',
  });
type FormValues = z.infer<typeof formSchema>;

const EMPTY: FormValues = { currentPassword: '', newPassword: '', confirm: '' };

export function ChangePasswordForm() {
  const { acceptToken } = useAuth();
  const [message, setMessage] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const form = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: EMPTY });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ currentPassword, newPassword }) => {
    setMessage(null);
    try {
      const token = await apiData<AccessTokenResponse>('/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      await acceptToken(token);
      form.reset(EMPTY);
      setMessage({
        kind: 'success',
        text: 'Đã đổi mật khẩu. Các phiên đăng nhập trên thiết bị khác đã bị đăng xuất.',
      });
    } catch (err) {
      setMessage({
        kind: 'error',
        text: applyServerErrors(err, form.setError, ['currentPassword', 'newPassword']),
      });
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {message ? <FormAlert kind={message.kind}>{message.text}</FormAlert> : null}
      <FieldGroup>
        <TextField
          id="cp-current"
          label="Mật khẩu hiện tại"
          type="password"
          autoComplete="current-password"
          registration={form.register('currentPassword')}
          error={errors.currentPassword}
        />
        <TextField
          id="cp-new"
          label="Mật khẩu mới"
          type="password"
          autoComplete="new-password"
          description={PASSWORD_HINT}
          registration={form.register('newPassword')}
          error={errors.newPassword}
        />
        <TextField
          id="cp-confirm"
          label="Nhập lại mật khẩu mới"
          type="password"
          autoComplete="new-password"
          registration={form.register('confirm')}
          error={errors.confirm}
        />
      </FieldGroup>
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? <Spinner aria-hidden /> : null}
        Đổi mật khẩu
      </Button>
    </form>
  );
}
