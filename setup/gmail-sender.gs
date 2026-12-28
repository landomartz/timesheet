// CrewSheet: emails timesheets to the office from this Gmail account.
// Paste into script.google.com. Fill in ONLY the two lines below.
const OFFICE_EMAIL = 'write-the-email-here';
const OFFICE_CODE  = 'write-a-code-here';   // foremen type it once; at least 6 characters

function doGet() { return reply({ ok: true, message: 'CrewSheet sender is ready' }); }

function doPost(e) {
  try {
    if (OFFICE_EMAIL.indexOf('@') < 1 || OFFICE_CODE.length < 6 || OFFICE_CODE === 'write-a-code-here')
      return reply({ error: 'The office email is not set up yet' });

    const cache = CacheService.getScriptCache();
    const wrong = Number(cache.get('wrong') || 0);
    if (wrong >= 30) return reply({ error: 'Too many wrong codes. Try again in an hour' });

    const d = JSON.parse(e.postData.contents);
    if (String(d.code || '').trim().toLowerCase() !== OFFICE_CODE.trim().toLowerCase()) {
      cache.put('wrong', String(wrong + 1), 3600);
      return reply({ error: 'That code is not right' });
    }

    const pdf = Utilities.base64Decode(String(d.pdf || ''));
    if (pdf.length > 18000000 || pdf.slice(0, 4).join() !== '37,80,68,70') // "%PDF"
      return reply({ error: 'The PDF could not be read' });

    // If the phone lost signal after we sent it and tries again, don't send twice
    const id = 'sent' + String(d.id || '').replace(/\W/g, '').slice(0, 80);
    if (cache.get(id)) return reply({ ok: true });

    const line = function (s, n) { return String(s || '').replace(/[\r\n]+/g, ' ').slice(0, n); };
    MailApp.sendEmail(OFFICE_EMAIL, line(d.subject, 200) || 'Timesheet', String(d.text || '').slice(0, 2000), {
      name: 'CrewSheet',
      attachments: [Utilities.newBlob(pdf, 'application/pdf', line(d.filename, 150) || 'Timesheet.pdf')]
    });
    cache.put(id, '1', 600);
    return reply({ ok: true });
  } catch (err) {
    console.error(err);
    return reply({ error: 'The email could not be sent' });
  }
}

function reply(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Run this once from the editor to give permission and get a test email.
function test() {
  MailApp.sendEmail(OFFICE_EMAIL, 'CrewSheet test', 'It works. Timesheets will arrive at this address.', { name: 'CrewSheet' });
}
