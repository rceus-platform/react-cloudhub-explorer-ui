/**
 * PasscodeOverlay Component
 *
 * Responsibilities:
 * - Provide a secure entry point for the application
 * - Support both Quick PIN access and full Admin credentials
 * - Handle login flow with the backend API
 */

import React, { useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Shield, Key, User as UserIcon, Lock, Loader2, ChevronRight, Hash } from 'lucide-react';
import styles from './PasscodeOverlay.module.css';

interface AuthOverlayProps {
  onVerify: (pin: string) => Promise<boolean>;
  onLogin: (username: string, passcode: string) => Promise<boolean>;
  onGoogleLogin?: () => void;
  error?: string | null;
}

/** Horizontal slide variants for tab content switching */
const slideVariants = {
  enterFromLeft: { opacity: 0, x: -40 },
  enterFromRight: { opacity: 0, x: 40 },
  center: { opacity: 1, x: 0 },
  exitToLeft: { opacity: 0, x: -40 },
  exitToRight: { opacity: 0, x: 40 },
};

export const PasscodeOverlay: React.FC<AuthOverlayProps> = ({
  onVerify,
  onLogin,
  onGoogleLogin,
  error: externalError,
}) => {
  const [mode, setMode] = useState<'pin' | 'login'>('pin');
  const [pin, setPin] = useState(['', '', '', '']);
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  /** Track slide direction: true = sliding right (pin→login), false = sliding left */
  const [slideRight, setSlideRight] = useState(true);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([null, null, null, null]);

  const performPinSubmit = useCallback(async (pinString: string) => {
    if (pinString.length === 4) {
      setIsSubmitting(true);
      setLocalError(null);
      const success = await onVerify(pinString);
      if (!success) {
        setPin(['', '', '', '']);
        inputRefs.current[0]?.focus();
      }
      setIsSubmitting(false);
    }
  }, [onVerify]);

  const handlePinSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    performPinSubmit(pin.join(''));
  };

  const handlePinChange = (index: number, value: string) => {
    if (value.length > 1) value = value[value.length - 1];
    if (!/^\d*$/.test(value)) return;

    const newPin = [...pin];
    newPin[index] = value;
    setPin(newPin);

    if (value && index < 3) {
      inputRefs.current[index + 1]?.focus();
    } else if (value && index === 3 && newPin.join('').length === 4) {
      performPinSubmit(newPin.join(''));
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !pin[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setLocalError(null);
    await onLogin(username, password);
    setIsSubmitting(false);
  };

  const switchMode = (newMode: 'pin' | 'login') => {
    if (newMode === mode) return;
    setSlideRight(newMode === 'login');
    setMode(newMode);
  };

  const error = externalError || localError;

  return (
    <div className={styles.overlay}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className={styles.card}
      >
        <div className={styles.header}>
          <div className={styles.iconCircle}>
            <Shield className={styles.shieldIcon} size={28} />
          </div>
          <h2 className={styles.title}>CloudHub Explorer</h2>
          <p className={styles.subtitle}>
            {mode === 'pin' ? 'Enter quick access PIN' : 'Sign in with administrator credentials'}
          </p>
        </div>

        <div className={styles.tabs}>
          <button
            className={`${styles.tab} ${mode === 'pin' ? styles.activeTab : ''}`}
            onClick={() => switchMode('pin')}
          >
            <Hash size={14} /> Quick PIN
          </button>
          <button
            className={`${styles.tab} ${mode === 'login' ? styles.activeTab : ''}`}
            onClick={() => switchMode('login')}
          >
            <UserIcon size={14} /> Admin Login
          </button>
        </div>

        <AnimatePresence mode="wait">
          {mode === 'pin' ? (
            <motion.form
              key="pin-form"
              initial={slideRight ? 'enterFromLeft' : 'enterFromRight'}
              animate="center"
              exit={slideRight ? 'exitToLeft' : 'exitToRight'}
              variants={slideVariants}
              transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
              onSubmit={handlePinSubmit}
              className={styles.form}
            >
              <div className={styles.pinInputs}>
                {pin.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => { inputRefs.current[index] = el; }}
                    type="password"
                    maxLength={1}
                    inputMode="numeric"
                    value={digit}
                    onChange={(e) => handlePinChange(index, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(index, e)}
                    className={styles.pinDigit}
                    autoFocus={index === 0}
                    disabled={isSubmitting}
                    aria-label={`PIN digit ${index + 1}`}
                  />
                ))}
              </div>
              <button type="submit" className={styles.submitBtn} disabled={pin.join('').length < 4 || isSubmitting}>
                {isSubmitting ? <Loader2 className={styles.spin} size={20} /> : 'Unlock Now'}
              </button>
            </motion.form>
          ) : (
            <motion.form
              key="login-form"
              initial={slideRight ? 'enterFromRight' : 'enterFromLeft'}
              animate="center"
              exit={slideRight ? 'exitToRight' : 'exitToLeft'}
              variants={slideVariants}
              transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
              onSubmit={handleLoginSubmit}
              className={styles.form}
            >
              <div className={styles.inputGroup}>
                <div className={styles.inputIcon}>
                  <UserIcon size={18} />
                </div>
                <input
                  type="text"
                  placeholder="Username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className={styles.textInput}
                  required
                  disabled={isSubmitting}
                  aria-label="Username"
                />
              </div>
              <div className={styles.inputGroup}>
                <div className={styles.inputIcon}>
                  <Key size={18} />
                </div>
                <input
                  type="password"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={styles.textInput}
                  required
                  disabled={isSubmitting}
                  aria-label="Password"
                />
              </div>
              <button type="submit" className={styles.submitBtn} disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className={styles.spin} size={20} /> : (
                  <>
                    Sign In <ChevronRight size={18} />
                  </>
                )}
              </button>
            </motion.form>
          )}
        </AnimatePresence>

        {onGoogleLogin && (
          <>
            <div className={styles.divider}>
              <span>or</span>
            </div>
            <button
              type="button"
              onClick={onGoogleLogin}
              className={styles.googleBtn}
            >
              <svg
                className={styles.googleIcon}
                viewBox="0 0 24 24"
                width="18"
                height="18"
                aria-hidden="true"
              >
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              Sign in with Google
            </button>
          </>
        )}

        {error && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className={styles.errorMsg}
          >
            {error}
          </motion.div>
        )}

        <div className={styles.footer}>
          <Lock size={12} /> Secure encrypted connection
        </div>
      </motion.div>
    </div>
  );
};
