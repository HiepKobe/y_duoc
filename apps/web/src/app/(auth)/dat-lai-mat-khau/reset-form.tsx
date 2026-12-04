'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { passwordSchema, resetTokenSchema } from '@yduoc/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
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
import { apiFetch } from '@/lib/api-client';

const formSchema = z
  .object({ newPassword: passwordSchema, confirm: z.string() })
  .refine((v) => v.newPassword === v.confirm, {
    path: ['confirm'],
    message: 'Mật khẩu nhập lại không khớp',
  });
type FormValues = z.infer<typeof formSchema>;

export function ResetForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = resetTokenSchema.safeParse(params.get('token') ?? '');
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { newPassword: '', confirm: '' },
  });
  const { errors, isSubmitting } = form.formState;

  if (!token.success) {
    return (
      <div className="space-y-4">
        <FormAlert kind="error">
          Liên kết đặt lại mật khẩu không hợp lệ hoặc đã bị cắt ngắn.
        </FormAlert>
        <Button asChild variant="outline" className="h-10 w-full">
          <Link href="/quen-mat-khau">Yêu cầu liên kết mới</Link>
        </Button>
      </div>
    );
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        body: { token: token.data, newPassword: values.newPassword },
        anonymous: true,
      });
      router.replace('/dang-nhap?da-dat-lai=1');
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, ['newPassword']));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError ? <FormAlert kind="error">{formError}</FormAlert> : null}
      <FieldGroup>
        <TextField
          id="reset-password"
          label="Mật khẩu mới"
          type="password"
          autoComplete="new-password"
          description={PASSWORD_HINT}
          registration={form.register('newPassword')}
          error={errors.newPassword}
        />
        <TextField
          id="reset-confirm"
          label="Nhập lại mật khẩu mới"
          type="password"
          autoComplete="new-password"
          registration={form.register('confirm')}
          error={errors.confirm}
        />
      </FieldGroup>
      <Button type="submit" className="h-10 w-full" disabled={isSubmitting}>
        {isSubmitting ? <Spinner aria-hidden /> : null}
        Đặt lại mật khẩu
      </Button>
    </form>
  );
}
