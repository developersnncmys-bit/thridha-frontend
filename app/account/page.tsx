'use client';

import { useEffect, useState } from 'react';
import AccountShell from '@/components/account/AccountShell';
import { useAuth } from '@/lib/auth';

function validateName(v: string) {
  if (!v.trim()) return 'Name is required.';
  if (v.trim().length < 2) return 'Enter at least 2 characters.';
  return '';
}

function validatePhone(v: string) {
  const digits = v.replace(/\D/g, '');
  if (!digits) return 'Phone number is required.';
  if (!/^[6-9]\d{9}$/.test(digits))
    return 'Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9.';
  return '';
}

function validateEmail(v: string) {
  if (!v.trim()) return 'Email is required.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()))
    return 'Enter a valid email address.';
  return '';
}

export default function AccountDetailsPage() {
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [saved, setSaved] = useState(false);

  // per-field errors — empty string = no error
  const [errors, setErrors] = useState({ name: '', phone: '', email: '' });
  // track which fields have been touched to show errors only after interaction
  const [touched, setTouched] = useState({ name: false, phone: false, email: false });

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setEmail(user.email);
    setPhone(user.mobile ?? '');
  }, [user]);

  const touch = (field: keyof typeof touched) =>
    setTouched((t) => ({ ...t, [field]: true }));

  const revalidate = (field: 'name' | 'phone' | 'email', value: string) => {
    const msg =
      field === 'name' ? validateName(value)
      : field === 'phone' ? validatePhone(value)
      : validateEmail(value);
    setErrors((e) => ({ ...e, [field]: msg }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    // Mark all fields touched so errors become visible
    setTouched({ name: true, phone: true, email: true });
    const errs = {
      name: validateName(name),
      phone: validatePhone(phone),
      email: validateEmail(email),
    };
    setErrors(errs);
    if (errs.name || errs.phone || errs.email) return;

    if (!user) return;
    setSaved(true);
    setTimeout(() => setSaved(false), 2200);
  };

  return (
    <AccountShell title="Account Details">
      <form onSubmit={handleSave} noValidate autoComplete="off" className="max-w-xl bg-white border border-ink/10 p-6 md:p-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field label="Full Name" error={touched.name ? errors.name : ''}>
            <input
              type="text"
              value={name}
              autoComplete="off"
              onChange={(e) => {
                // Strip digits and special characters — allow letters, spaces, hyphens, apostrophes
                const filtered = e.target.value.replace(/[^a-zA-ZÀ-ɏ\s'\-]/g, '');
                setName(filtered);
                if (touched.name) revalidate('name', filtered);
              }}
              onBlur={() => { touch('name'); revalidate('name', name); }}
              className={`w-full border focus:outline-none transition-colors bg-transparent px-3 py-2.5 text-sm text-ink ${
                touched.name && errors.name
                  ? 'border-red-500 focus:border-red-500'
                  : 'border-ink/20 focus:border-ink'
              }`}
            />
          </Field>

          <Field label="Phone" error={touched.phone ? errors.phone : ''}>
            <input
              type="tel"
              value={phone}
              autoComplete="off"
              inputMode="numeric"
              maxLength={10}
              onChange={(e) => {
                // Strip everything except digits
                const filtered = e.target.value.replace(/\D/g, '');
                setPhone(filtered);
                if (touched.phone) revalidate('phone', filtered);
              }}
              onBlur={() => { touch('phone'); revalidate('phone', phone); }}
              placeholder="98765 43210"
              className={`w-full border focus:outline-none transition-colors bg-transparent px-3 py-2.5 text-sm text-ink placeholder:text-ink/40 ${
                touched.phone && errors.phone
                  ? 'border-red-500 focus:border-red-500'
                  : 'border-ink/20 focus:border-ink'
              }`}
            />
          </Field>

          <Field label="Email" full error={touched.email ? errors.email : ''}>
            <input
              type="email"
              value={email}
              autoComplete="off"
              onChange={(e) => { setEmail(e.target.value); if (touched.email) revalidate('email', e.target.value); }}
              onBlur={() => { touch('email'); revalidate('email', email); }}
              className={`w-full border focus:outline-none transition-colors bg-transparent px-3 py-2.5 text-sm text-ink ${
                touched.email && errors.email
                  ? 'border-red-500 focus:border-red-500'
                  : 'border-ink/20 focus:border-ink'
              }`}
            />
          </Field>
        </div>

        <div className="mt-7 pt-5 border-t border-ink/10 flex items-center justify-between gap-4 flex-wrap">
          <button
            type="submit"
            className="bg-maroon-deep text-ivory px-6 py-2.5 text-sm font-semibold tracking-wide hover:bg-maroon transition-colors"
          >
            Save Changes
          </button>
          {saved && (
            <span className="text-xs text-peacock font-medium" role="status">
              Saved.
            </span>
          )}
        </div>
      </form>

      <div className="mt-6 max-w-xl bg-white border border-ink/10 p-6 md:p-8">
        <div className="text-sm font-semibold text-ink">Password</div>
        <div className="mt-1 text-xs text-ink/60">
          Reset link will be sent to your registered email.
        </div>
        <button
          type="button"
          className="mt-4 border border-ink text-ink px-5 py-2 text-sm font-medium hover:bg-maroon-deep hover:text-ivory transition-colors"
        >
          Send Reset Link
        </button>
      </div>
    </AccountShell>
  );
}

function Field({
  label,
  children,
  full,
  error,
}: {
  label: string;
  children: React.ReactNode;
  full?: boolean;
  error?: string;
}) {
  return (
    <div className={full ? 'md:col-span-2' : ''}>
      <label className="block">
        <span className="block text-xs font-semibold text-ink mb-1.5">{label}</span>
        {children}
      </label>
      {error && (
        <p className="mt-1 text-xs text-red-600">{error}</p>
      )}
    </div>
  );
}
