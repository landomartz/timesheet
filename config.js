// Connection to the office database (see setup/README.md).
// While these are empty, the crew clock is a demo with made-up data.
// The publishable (anon) key is meant to be public: the database rules in
// setup/schema.sql decide who sees what. NEVER put the secret/service_role key here.
const CLOUD_CONFIG = { url: 'https://owdpyxavmvupblrrtwmx.supabase.co', key: 'sb_publishable_KItnI97OSNid8q4hH9dr2Q_78s0Sm_Q' };

// The connection above runs the crew clock. The office part ("Submit week" and
// office.html) stays off, with office.html as a demo, until this is true.
const OFFICE_ON = false;

// "Send to office" button: the web app address (ends in /exec) of
// setup/gmail-sender.gs. While empty, the button is not shown.
const EMAIL_URL = '';
