import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';
import AuthLayout from '@/components/AuthLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { fampocket } from '@/api/famPocketClient';
import { safeReturnTo } from '@/lib/authReturnTo';

export default function ForgotPassword() {
  const [sent,setSent] = useState(false);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const login = '/login?returnTo=' + encodeURIComponent(safeReturnTo());
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const form = new FormData(event.currentTarget);
      const email = form.get('email');
      const payload = sent ? {email,code:form.get('code'),password:form.get('password')} : {email};
      const result = await fampocket.auth.resetPassword(payload);
      if (result.ok) window.location.replace(login);
      else setSent(true);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <AuthLayout icon={Mail} title="Reset password"
    subtitle={sent ? 'If your account is eligible, check your email for a recovery code.' : 'Enter the email you used to create your account.'}
    footer={<Link to={login}>Back to login</Link>}>
    <form className="space-y-4" onSubmit={submit}>
      <label className="block text-sm">Email<Input type="email" name="email" autoComplete="email" readOnly={sent} required /></label>
      {sent && <>
        <label className="block text-sm">Recovery code<Input name="code" inputMode="numeric" autoComplete="one-time-code" required /></label>
        <label className="block text-sm">New password<Input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={256} required /></label>
        <button type="button" disabled={busy} onClick={()=>setSent(false)}>Request a new code</button>
      </>}
      {error && <p role="alert">{error}</p>}
      <Button type="submit" className="w-full" disabled={busy}>{sent ? 'Save password' : 'Send code'}</Button>
    </form>
  </AuthLayout>;
}
