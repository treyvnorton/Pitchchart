/**
 * Create a login or sign in, with a name and either an email (and password)
 * or a phone number (and a texted code).
 */
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Card, Field, Segmented, palette } from '@/features/common/ui';
import { sendPhoneCode, signInWithEmail, signUpWithEmail, verifyPhoneCode } from '@/sync/account';

type Method = 'email' | 'phone';
type Mode = 'create' | 'signin';

export function SignInForm({ onDone }: { onDone?: () => void }) {
  const [mode, setMode] = useState<Mode>('create');
  const [method, setMethod] = useState<Method>('email');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | undefined>();

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    try {
      await fn();
    } catch (e: any) {
      setError(friendly(String(e?.message ?? e)));
    } finally {
      setBusy(false);
    }
  };

  const needName = mode === 'create';
  const nameOk = !needName || name.trim().length > 0;

  const submitEmail = () =>
    run(async () => {
      if (mode === 'create') {
        const signedIn = await signUpWithEmail(name, email, password);
        if (!signedIn) {
          setNotice(`We sent a confirmation link to ${email.trim()}. Open it, then come back and sign in.`);
          setMode('signin');
          return;
        }
      } else {
        await signInWithEmail(email, password);
      }
      onDone?.();
    });

  const submitPhone = () =>
    run(async () => {
      if (!codeSent) {
        await sendPhoneCode(phone, needName ? name : undefined);
        setCodeSent(true);
        setNotice('We texted you a code.');
        return;
      }
      await verifyPhoneCode(phone, code);
      onDone?.();
    });

  return (
    <Card style={{ padding: 16 }}>
      <Segmented
        value={mode}
        options={[
          { value: 'create', label: 'Create login' },
          { value: 'signin', label: 'Sign in' },
        ]}
        onChange={(m) => {
          setMode(m);
          setError(undefined);
        }}
      />
      <Segmented
        label="Use"
        value={method}
        options={[
          { value: 'email', label: 'Email' },
          { value: 'phone', label: 'Phone' },
        ]}
        onChange={(m) => {
          setMethod(m);
          setCodeSent(false);
          setError(undefined);
        }}
      />
      {needName ? (
        <Field label="Your name" value={name} onChangeText={setName} placeholder="First and last name" autoComplete="name" testID="signin-name" />
      ) : null}
      {method === 'email' ? (
        <>
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            testID="signin-email"
          />
          <Field
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
            hint={mode === 'create' ? 'At least 8 characters' : undefined}
            testID="signin-password"
          />
          <Button
            label={busy ? 'Please wait…' : mode === 'create' ? 'Create login' : 'Sign in'}
            disabled={busy || !nameOk || !email.includes('@') || password.length < (mode === 'create' ? 8 : 1)}
            onPress={submitEmail}
            testID="signin-submit"
          />
        </>
      ) : (
        <>
          <Field
            label="Mobile number"
            value={phone}
            onChangeText={(v) => {
              setPhone(v);
              setCodeSent(false);
            }}
            placeholder="(555) 555-0100"
            keyboardType="phone-pad"
            autoComplete="tel"
          />
          {codeSent ? (
            <Field label="Code" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" />
          ) : null}
          <Button
            label={busy ? 'Please wait…' : codeSent ? 'Verify code' : 'Text me a code'}
            disabled={busy || !nameOk || phone.replace(/\D/g, '').length < 10 || (codeSent && code.trim().length < 4)}
            onPress={submitPhone}
          />
        </>
      )}
      {notice ? <Text style={{ color: palette.win, marginTop: 10 }}>{notice}</Text> : null}
      {error ? <Text style={{ color: palette.loss, marginTop: 10 }}>{error}</Text> : null}
      <View style={{ height: 2 }} />
    </Card>
  );
}

function friendly(msg: string): string {
  if (/network|fetch/i.test(msg)) return 'No connection. Signing in needs signal; charting works offline.';
  if (/phone.*(provider|disabled|unsupported)|sms/i.test(msg))
    return 'Phone sign-in is not turned on for this team yet. Use email for now.';
  if (/invalid login/i.test(msg)) return 'That email and password don’t match.';
  if (/not confirmed/i.test(msg)) return 'Confirm your email first: open the link we sent you.';
  if (/already registered/i.test(msg)) return 'That email already has a login. Switch to Sign in.';
  return msg;
}
