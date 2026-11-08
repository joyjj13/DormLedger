// ============================================================
// frontend-auth.js - the login page and the sign-up page
// REQUIREMENT: JavaScript - forms, validation and Fetch API
//
// This one file is used by login.html AND signup.html.
// It checks which form exists on the page and handles it.
// ============================================================

// If the user is already logged in, skip the form and go to their portal
(async function skipIfLoggedIn() {
  if (!getToken()) return;
  try {
    const user = await api('GET', '/auth/me');
    window.location.href = user.role === 'landlord' ? 'landlord.html' : 'student.html';
  } catch (err) { /* old token - stay on the page */ }
})();

// Send the user to the right portal after logging in or signing up
function goToPortal(user) {
  window.location.href = user.role === 'landlord' ? 'landlord.html' : 'student.html';
}

// ---------- LOGIN FORM ----------
const loginForm = document.getElementById('login-form');
if (loginForm) {
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault(); // stop the page from reloading
    const button = loginForm.querySelector('button[type=submit]');
    button.disabled = true;
    try {
      const result = await api('POST', '/auth/login', {
        email: document.getElementById('email').value,
        password: document.getElementById('password').value,
      });
      saveToken(result.token);
      goToPortal(result.user);
    } catch (err) {
      toast(err.message, 'error');
      button.disabled = false;
    }
  });
}

// ---------- SIGN-UP FORM ----------
const signupForm = document.getElementById('signup-form');
if (signupForm) {
  let role = 'student'; // current choice: student or landlord

  // Show only the fields that match the chosen role
  function updateRoleFields() {
    document.getElementById('student-fields').classList.toggle('hidden', role !== 'student');
    document.getElementById('landlord-fields').classList.toggle('hidden', role !== 'landlord');
    document.querySelectorAll('.role-btn').forEach((b) => b.classList.toggle('active', b.dataset.role === role));
  }
  document.querySelectorAll('.role-btn').forEach((b) =>
    b.addEventListener('click', () => { role = b.dataset.role; updateRoleFields(); })
  );
  updateRoleFields();

  // Fill the "Your dorm" dropdown with the dorms from the database
  api('GET', '/auth/dorms').then((dorms) => {
    const select = document.getElementById('dorm');
    select.innerHTML = dorms.length
      ? '<option value="">Select your dorm</option>' + dorms.map((d) => `<option value="${d.id}">${esc(d.dorm_name)} — ${esc(d.landlord_name)}</option>`).join('')
      : '<option value="">No dorms registered yet</option>';
  });

  signupForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = signupForm.querySelector('button[type=submit]');
    button.disabled = true;
    try {
      const result = await api('POST', '/auth/signup', {
        role,
        fullName: document.getElementById('fullName').value,
        email: document.getElementById('email').value,
        password: document.getElementById('password').value,
        dormName: document.getElementById('dormName').value,
        landlordId: document.getElementById('dorm').value,
        room: document.getElementById('room').value,
      });
      saveToken(result.token);
      goToPortal(result.user);
    } catch (err) {
      toast(err.message, 'error');
      button.disabled = false;
    }
  });
}
