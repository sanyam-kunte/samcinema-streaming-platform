(async function () {
  const { auth } = window.SamCinema;
  const { updateAuthUI, toast } = window.SamCinemaUI;

  const currentUser = await updateAuthUI();
  const mode = document.body.dataset.authMode;
  const params = new URLSearchParams(window.location.search);
  function safeNext(raw) {
    if (!raw) return 'main.html';
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.includes('\\') || /^[a-z]+:/i.test(trimmed) || trimmed.includes('..') || trimmed.includes('@')) {
      return 'main.html';
    }
    return trimmed.replace(/^\/+/, '') || 'main.html';
  }
  const nextUrl = safeNext(params.get('next'));

  if (currentUser && (mode === 'login' || mode === 'register')) {
    window.location.href = nextUrl;
    return;
  }

  const alertEl = document.getElementById('auth-alert');
  const googleBtn = document.getElementById('google-signin-btn');
  const googleHint = document.getElementById('google-hint');
  const switchToReg = document.getElementById('switch-to-register');
  const switchToLogin = document.getElementById('switch-to-login');

  if (switchToReg && params.get('next')) {
    switchToReg.href = `create new acount.html?next=${encodeURIComponent(nextUrl)}`;
  }
  if (switchToLogin && params.get('next')) {
    switchToLogin.href = `sign_in.html?next=${encodeURIComponent(nextUrl)}`;
  }

  function showAlert(msg, kind = 'error') {
    if (!alertEl) return;
    alertEl.className = `auth-alert auth-alert-${kind}`;
    alertEl.textContent = msg;
    alertEl.hidden = false;
  }

  function clearAlert() {
    if (alertEl) alertEl.hidden = true;
  }

  // Handle OAuth redirect errors clearly
  const oauthErr = params.get('error');
  if (oauthErr) {
    const errMessages = {
      google_not_configured:
        'Google Sign-In needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env before signing in with Google.',
      access_denied: 'Google sign-in was cancelled.',
      google_state_invalid: 'Google sign-in session expired. Please try again.',
      GOOGLE_EMAIL_UNVERIFIED: 'Your Google account email must be verified to sign in.',
      GOOGLE_TOKEN_EXCHANGE_FAILED: 'Could not complete Google token exchange. Check your OAuth redirect URI.',
    };
    showAlert(errMessages[oauthErr] || `Google sign-in error: ${oauthErr}`, oauthErr === 'google_not_configured' ? 'info' : 'error');
  }

  // Check Google provider readiness
  let googleEnabled = false;
  if (googleBtn) {
    googleBtn.href = `/api/auth/google?next=${encodeURIComponent(nextUrl)}`;
    try {
      const providers = await auth.providers();
      googleEnabled = Boolean(providers?.google?.enabled);
      if (!googleEnabled) {
        googleBtn.classList.add('is-unconfigured');
        if (googleHint) {
          googleHint.textContent = `Google OAuth setup required in .env (Callback URL: ${providers?.google?.callbackUrl || '/api/auth/google/callback'})`;
          googleHint.hidden = false;
        }
      }
    } catch {
      googleEnabled = false;
    }

    googleBtn.addEventListener('click', (e) => {
      if (!googleEnabled) {
        e.preventDefault();
        showAlert(
          'Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env and restart the server.',
          'info'
        );
      }
    });
  }

  // Password show/hide toggles
  document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.togglePassword);
      if (!input) return;
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.textContent = showing ? 'Show' : 'Hide';
      btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    });
  });

  // Login submission
  const loginForm = document.getElementById('login-form');
  const loginBtn = document.getElementById('login-submit-btn');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();
      const username = document.getElementById('username')?.value.trim();
      const password = document.getElementById('password')?.value || '';
      if (!username || !password) {
        showAlert('Please enter your email or username and password.');
        return;
      }

      if (loginBtn) {
        loginBtn.disabled = true;
        loginBtn.textContent = 'Signing in...';
      }
      try {
        await auth.login({ username, password });
        showAlert('Signed in! Redirecting...', 'success');
        toast('Welcome back to SamCinema!', 'success');
        setTimeout(() => {
          window.location.href = nextUrl;
        }, 350);
      } catch (err) {
        showAlert(err.message || 'Sign in failed');
        toast(err.message || 'Sign in failed', 'error');
      } finally {
        if (loginBtn) {
          loginBtn.disabled = false;
          loginBtn.textContent = 'Sign In';
        }
      }
    });
  }

  // Registration submission
  const registerForm = document.getElementById('register-form');
  const registerBtn = document.getElementById('register-submit-btn');
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAlert();
      const displayName = document.getElementById('displayName')?.value.trim();
      const username = document.getElementById('username')?.value.trim();
      const email = document.getElementById('email')?.value.trim();
      const password = document.getElementById('password')?.value || '';
      const confirmPassword = document.getElementById('confirmPassword')?.value || '';

      if (!username || username.length < 3) {
        showAlert('Username must be at least 3 characters.');
        return;
      }
      if (!email) {
        showAlert('Please enter a valid email address.');
        return;
      }
      if (password.length < 6) {
        showAlert('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        showAlert('Passwords do not match.');
        return;
      }

      if (registerBtn) {
        registerBtn.disabled = true;
        registerBtn.textContent = 'Creating account...';
      }
      try {
        await auth.register({
          username,
          email,
          password,
          displayName: displayName || undefined,
        });
        showAlert('Account created! Signing you in...', 'success');
        toast('Account created! Welcome to SamCinema.', 'success');
        setTimeout(() => {
          window.location.href = nextUrl;
        }, 450);
      } catch (err) {
        showAlert(err.message || 'Registration failed');
        toast(err.message || 'Registration failed', 'error');
      } finally {
        if (registerBtn) {
          registerBtn.disabled = false;
          registerBtn.textContent = 'Create Account';
        }
      }
    });
  }
})();
