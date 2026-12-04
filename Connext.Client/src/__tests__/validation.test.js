import { describe, expect, it } from 'vitest';
import {
  getPasswordStrength,
  normalizePhone,
  validateConfirmPassword,
  validateEmail,
  validatePassword,
  validatePhone,
} from '../utils/validation.js';

describe('form validation', () => {
  it('normalizes and validates a phone number', () => {
    expect(normalizePhone(' 0912-345 678 ')).toBe('0912345678');
    expect(validatePhone('0912 345 678')).toBe('');
    expect(validatePhone('123')).toMatch(/phone number/i);
  });

  it('validates optional email and matching passwords', () => {
    expect(validateEmail('')).toBe('');
    expect(validateEmail('person@example.com')).toBe('');
    expect(validateEmail('not-an-email')).not.toBe('');
    expect(validateConfirmPassword('secret', 'secret')).toBe('');
    expect(validateConfirmPassword('secret', 'different')).not.toBe('');
  });

  it('reports password length and strength', () => {
    expect(validatePassword('short', { minLength: 8 })).not.toBe('');
    expect(getPasswordStrength('Asecure1!').level).toBe('strong');
  });
});
