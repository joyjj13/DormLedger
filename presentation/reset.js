// ============================================================
// reset.js - forgot-password.html and reset-password.html
// ============================================================

// ---------- FORGOT PASSWORD: ask for the email link ----------
const forgotForm = document.getElementById('forgot-form');
if (forgotForm) {
  forgotForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = forgotForm.querySelector('button[type=submit]');
    button.disabled = true;
    try {
      const result = await api('POST', '/auth/forgot-password', { email: document.getElementById('email').value });
      toast(result.message);
      forgotForm.reset();
    } catch (err) {
      toast(err.message, 'error');
    }
    button.disabled = false;
  });
}

// ---------- RESET PASSWORD: save the new password ----------
const resetForm = document.getElementById('reset-form');
if (resetForm) {
  const token = new URLSearchParams(window.location.search).get('token');
  if (!token) toast('This reset link is not valid', 'error');

  resetForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const password = document.getElementById('password').value;
    if (password !== document.getElementById('password2').value) return toast('The two passwords do not match', 'error');
    const button = resetForm.querySelector('button[type=submit]');
    button.disabled = true;
    try {
      await api('POST', '/auth/reset-password', { token, password });
      toast('Password changed! Taking you to log in...');
      setTimeout(() => { window.location.href = 'login.html'; }, 1500);
    } catch (err) {
      toast(err.message, 'error');
      button.disabled = false;
    }
  });
}