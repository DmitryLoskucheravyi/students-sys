import { useState } from 'react';
import { api } from '../api.js';
import { ThemeButton, useAuth } from '../session.jsx';
import { Button, Collapse, PageHead, PasswordInput, useAction } from '../ui.jsx';
import { formatPhone } from '../phone.js';
import { IconDown, IconLogout } from '../icons.jsx';
import { Avatar, AvatarPicker } from '../avatars.jsx';

export default function Profile() {
  const { user, setUser, logout } = useAuth();
  const [runAvatar, savingAvatar] = useAction();
  // Набір аватарок великий: показуємо його лише після натискання кнопки
  const [picking, setPicking] = useState(false);
  const pickAvatar = async (avatar) => {
    const r = await runAvatar(() => api('/auth/avatar', { method: 'PATCH', body: { avatar } }), 'Аватарку змінено');
    if (r) { setUser((u) => ({ ...u, avatar: r.avatar })); setPicking(false); }
  };
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [run, busy] = useAction();

  const submit = async (e) => {
    e.preventDefault();
    const ok = await run(() => api('/auth/password', { method: 'POST', body: { current, next } }), 'Пароль змінено');
    if (ok) {
      setCurrent('');
      setNext('');
    }
  };

  return (
    <>
      <div className="profile-head">
        <Avatar user={user} size={64} />
        <div>
          <PageHead title={user.name} />
          <p className="muted small">Логін: {user.login}{user.phone ? `, ${formatPhone(user.phone)}` : ''}</p>
        </div>
      </div>
      <section className="profile-form profile-avatar" aria-busy={savingAvatar}>
        <h2>Аватарка</h2>
        <Button variant="ghost" className="avatar-toggle" aria-expanded={picking} aria-controls="avatar-set" onClick={() => setPicking((v) => !v)}
          icon={<IconDown size={18} className="chev" />}>
          {picking ? 'Сховати аватарки' : 'Змінити аватарку'}
        </Button>
        <Collapse open={picking}>
          <div id="avatar-set"><AvatarPicker value={user.avatar} onChange={pickAvatar} name={user.name} /></div>
        </Collapse>
      </section>
      <form className="form profile-form" onSubmit={submit}>
        <h2>Зміна пароля</h2>
        <PasswordInput label="Поточний пароль" value={current} onChange={setCurrent} autoComplete="current-password" required />
        <PasswordInput label="Новий пароль" hint="Мінімум 8 символів" value={next} onChange={setNext} autoComplete="new-password" minLength={8} required />
        <div className="form-actions start">
          <Button type="submit" busy={busy}>Змінити пароль</Button>
        </div>
      </form>
      <div className="profile-tools only-mobile">
        <ThemeButton className="on-page" />
        <Button variant="ghost" icon={<IconLogout size={18} />} onClick={logout}>Вийти</Button>
      </div>
    </>
  );
}
