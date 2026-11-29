"use client";
import { useUiText } from "./UiLanguage";

import Link from "next/link";
import { ReferenceIcon as Icon } from "./ReferenceIcon";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  forgotPasswordAction,
  loginAction,
  registerAction,
  updatePasswordAction,
} from "../app/login/actions";

type Mode = "login" | "register" | "forgot" | "reset";
const initialAuthState = { status: "idle" as const, message: "" };

const actions = {
  login: loginAction,
  register: registerAction,
  forgot: forgotPasswordAction,
  reset: updatePasswordAction,
};

const buttonLabels = {
  login: "Войти",
  register: "Создать аккаунт",
  forgot: "Отправить ссылку",
  reset: "Сохранить новый пароль",
};

function SubmitButton({ mode }: { mode: Mode }) {
  const tr = useUiText();

  const { pending } = useFormStatus();
  return (
    <button className="auth-submit" type="submit" disabled={pending}>
      {pending ? tr("Подождите…") : tr(buttonLabels[mode])}{!pending && <Icon name="ArrowRight" size={18} />}
    </button>
  );
}

function PasswordVisibility({ visible, onToggle, field }: { visible: boolean; onToggle: () => void; field: string }) {
  const tr = useUiText();

  return <button type="button" onClick={onToggle} aria-label={visible ? tr("Скрыть пароль") : tr("Показать пароль")} aria-pressed={visible} aria-controls={field}>
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12C4.4 7.8 7.7 5.7 12 5.7S19.6 7.8 22 12C19.6 16.2 16.3 18.3 12 18.3S4.4 16.2 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {visible && <path d="M4 3.5 20 20.5" />}
    </svg>
  </button>;
}

export function AuthForm({ mode, next = "/account" }: { mode: Mode; next?: string }) {
  const tr = useUiText();

  const [state, action] = useActionState(actions[mode], initialAuthState);
  const [showPassword, setShowPassword] = useState(false);
  const [showRepeat, setShowRepeat] = useState(false);
  const hasPassword = mode !== "forgot";
  const hasEmail = mode !== "reset";

  return (
    <>
      <form className={`auth-form auth-form-${mode}`} action={action}>
        <input type="hidden" name="next" value={next} />
        {hasEmail && <div className="auth-field">
          <label htmlFor="email">{tr("Электронная почта")}</label>
          <div className="auth-input-wrap"><Icon name="Mail" /><input id="email" name="email" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} inputMode="email" placeholder="name@example.com" required maxLength={254} /></div>
        </div>}
        {hasPassword && <div className="auth-field">
          <div className="auth-label-row"><label htmlFor="password">{mode === "reset" ? tr("Новый пароль") : tr("Пароль")}</label>{mode === "login" && <Link href="/forgot-password">{tr("Забыли пароль?")}</Link>}</div>
          <div className="auth-password-field auth-input-wrap"><Icon name="LockKeyhole" />
            <input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "login" ? tr("Пароль") : tr("Не менее 8 символов")} required minLength={mode === "login" ? undefined : 8} maxLength={72} />
            <PasswordVisibility visible={showPassword} onToggle={() => setShowPassword(!showPassword)} field="password" />
          </div>
        </div>}
        {(mode === "register" || mode === "reset") && <div className="auth-field">
          <label htmlFor="passwordRepeat">{tr("Повторите пароль")}</label>
          <div className="auth-password-field auth-input-wrap"><Icon name="LockKeyhole" />
            <input id="passwordRepeat" name="passwordRepeat" type={showRepeat ? "text" : "password"} autoComplete="new-password" placeholder={tr("Повторите пароль")} required minLength={8} maxLength={72} />
            <PasswordVisibility visible={showRepeat} onToggle={() => setShowRepeat(!showRepeat)} field="passwordRepeat" />
          </div>
        </div>}
        {state.message && <div className={state.status === "success" ? "auth-feedback is-success" : "auth-feedback is-error"} role={state.status === "error" ? "alert" : "status"}>{tr(state.message)}</div>}
        <SubmitButton mode={mode} />
      </form>
      <div className="auth-switch">
        {mode === "login" && <>{tr("Нет аккаунта? ")}<Link href="/register">{tr("Зарегистрироваться")}</Link></>}
        {mode === "register" && <>{tr("Уже есть аккаунт? ")}<Link href="/login">{tr("Войти")}</Link></>}
        {(mode === "forgot" || mode === "reset") && <Link href="/login">{tr("Вернуться ко входу")}</Link>}
      </div>
      {mode === "register" && state.message && <p className="auth-main-foot"><Link href="/forgot-password">{tr("Восстановить пароль")}</Link></p>}
    </>
  );
}
