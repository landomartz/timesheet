// Connection to the office database (see setup/README.md).
// While these are empty the app works as before, without "Submit to office",
// and office.html shows a demo with made-up data.
// The publishable (anon) key is meant to be public: the database rules in
// setup/schema.sql decide who sees what. NEVER put the secret/service_role key here.
const CLOUD_CONFIG = { url: '', key: '' };

// "Send to office" button: the web app address (ends in /exec) of
// setup/gmail-sender.gs. While empty, the button is not shown.
const EMAIL_URL = '';
