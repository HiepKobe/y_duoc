'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { requiredText } from '@yduoc/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormAlert } from '@/components/form/form-alert';
import { applyServerErrors } from '@/components/form/server-errors';
import { TextField } from '@/components/form/text-field';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { apiFetch } from '@/lib/api-client';
import { useAuth } from '@/lib/auth/auth-context';

const formSchema = z.object({
  fullName: requiredText(2, 120),
  phone: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\+?[0-9 .-]{8,20}$/.test(v), 'Số điện thoại không hợp lệ'),
});
type FormValues = z.infer<typeof formSchema>;

export function ProfileForm({
  fullName,
  phone,
  canEdit,
}: {
  fullName: string;
  phone: string | null;
  canEdit: boolean;
}) {
  const { reload } = useAuth();
  const [message, setMessage] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { fullName, phone: phone ?? '' },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setMessage(null);
    try {
      await apiFetch('/me/profile', {
        method: 'PATCH',
        body: { fullName: values.fullName, phone: values.phone === '' ? null : values.phone },
      });
      await reload();
      form.reset(values);
      setMessage({ kind: 'success', text: 'Đã lưu hồ sơ' });
    } catch (err) {
      setMessage({
        kind: 'error',
        text: applyServerErrors(err, form.setError, ['fullName', 'phone']),
      });
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {message ? <FormAlert kind={message.kind}>{message.text}</FormAlert> : null}
      <fieldset disabled={!canEdit} className="space-y-4">
        <FieldGroup>
          <TextField
            id="profile-name"
            label="Họ và tên"
            autoComplete="name"
            registration={form.register('fullName')}
            error={errors.fullName}
          />
          <TextField
            id="profile-phone"
            label="Số điện thoại (không bắt buộc)"
            type="tel"
            autoComplete="tel"
            registration={form.register('phone')}
            error={errors.phone}
          />
        </FieldGroup>
        <Button type="submit" disabled={!isDirty || isSubmitting}>
          {isSubmitting ? <Spinner aria-hidden /> : null}
          Lưu hồ sơ
        </Button>
      </fieldset>
      {!canEdit ? (
        <p className="text-sm text-muted-foreground">Tài khoản của bạn không có quyền sửa hồ sơ.</p>
      ) : null}
    </form>
  );
}
