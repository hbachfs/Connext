import { z } from 'zod';
import { normalizePhone, PHONE_REGEX } from '../utils/validation.js';

function phoneField(t) {
  return z
    .string()
    .trim()
    .min(1, { error: t('Vui lòng nhập số điện thoại') })
    .transform(normalizePhone)
    .pipe(z.string().regex(PHONE_REGEX, { error: t('Số điện thoại không hợp lệ (9-15 chữ số)') }));
}

function requiredEmailField(t) {
  return z
    .string()
    .trim()
    .pipe(z.email({ error: t('Địa chỉ email không đúng định dạng') }));
}

function optionalEmailField(t) {
  return z
    .string()
    .trim()
    .pipe(z.union([z.literal(''), z.email({ error: t('Địa chỉ email không đúng định dạng') })]));
}

export const loginSchema = (t) =>
  z.object({
    phone: phoneField(t),
    password: z.string().min(1, { error: t('Vui lòng nhập mật khẩu') }),
  });

export const registerSchema = (t) =>
  z.object({
    fullName: z
      .string()
      .trim()
      .min(1, { error: t('Vui lòng nhập {{label}}', { label: t('họ và tên') }) }),
    phone: phoneField(t),
    email: requiredEmailField(t),
  });

export const profileSchema = (t) =>
  z.object({
    fullName: z
      .string()
      .trim()
      .min(1, { error: t('Vui lòng nhập {{label}}', { label: t('họ và tên') }) }),
    email: optionalEmailField(t),
  });

export const createGroupSchema = (t) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, { error: t('Vui lòng nhập tên nhóm') }),
    memberIds: z
      .array(z.union([z.string(), z.number()]))
      .min(2, { error: t('Vui lòng chọn ít nhất 2 thành viên') }),
  });
