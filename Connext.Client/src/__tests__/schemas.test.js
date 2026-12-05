import { describe, expect, it } from 'vitest';
import i18n from '../i18n/index.js';
import { createGroupSchema, loginSchema, profileSchema, registerSchema } from '../schemas/index.js';

const t = i18n.getFixedT('en');

describe('form schemas', () => {
  it('normalizes valid login phones and rejects invalid credentials', () => {
    expect(loginSchema(t).safeParse({ phone: '0912 345 678', password: 'secret' })).toMatchObject({
      success: true,
      data: { phone: '0912345678' },
    });
    expect(loginSchema(t).safeParse({ phone: '123', password: '' }).success).toBe(false);
  });

  it('validates required registration fields and permits an empty profile email', () => {
    expect(
      registerSchema(t).safeParse({
        fullName: '  Test User  ',
        phone: '+1 555 123 4567',
        email: 'person@example.com',
      }),
    ).toMatchObject({ success: true, data: { fullName: 'Test User' } });
    expect(profileSchema(t).safeParse({ fullName: 'Test User', email: '' }).success).toBe(true);
    expect(
      profileSchema(t).safeParse({ fullName: 'Test User', email: 'not-an-email' }).success,
    ).toBe(false);
  });

  it('requires a group name and at least two member IDs', () => {
    expect(createGroupSchema(t).safeParse({ name: 'Team', memberIds: ['a', 'b'] }).success).toBe(
      true,
    );
    expect(createGroupSchema(t).safeParse({ name: '', memberIds: ['a'] }).success).toBe(false);
  });
});
