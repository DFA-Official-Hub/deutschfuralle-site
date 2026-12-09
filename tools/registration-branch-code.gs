/**
 * Owner -> admins -> staff: send Google Form registrations to the right admin's team.
 * Add to the website automation Apps Script ("DFA Website Data" sheet > Extensions > Apps Script). NOT applied live yet:
 * running addBranchCodeQuestion() edits the live Google Form, so it needs the owner's go-ahead.
 *
 * 1) Run addBranchCodeQuestion() once. It adds ONE optional short-answer question at the end of the first section:
 *      "Referral code (filled automatically — leave as it is)"
 *    and writes the prefilled-link base to the log, e.g.
 *      https://docs.google.com/forms/d/e/<form id>/viewform?usp=pp_url&entry.123456789=
 *    Running it again does nothing (it finds the question by its title) and logs the same base.
 * 2) Paste that base in the admin portal: Admins > Google Form setup (site_settings.reg_form_prefill), and in
 *    registration.html (GFORM_PREFILL). Each admin's "Google Form link" is then that base + their code.
 * 3) In onRegistration(e), add one line to the intake call (next to receipt_url):
 *      branch_code: get(/referral code|branch code/i)
 *    The website checks the code; a missing, unknown or switched-off code goes to the owner's Unassigned queue.
 *    No admin name or email is ever on the form or in the link.
 * Works only in the ORIGINAL "DFA Registration Form A1 (Responses)" sheet's form (RESPONSES_SHEET_ID).
 */
var BRANCH_CODE_TITLE = 'Referral code (filled automatically — leave as it is)';

function addBranchCodeQuestion() {
  var form = FormApp.openByUrl(SpreadsheetApp.openById(RESPONSES_SHEET_ID).getFormUrl());
  var item = null;
  form.getItems(FormApp.ItemType.TEXT).forEach(function (it) { if (it.getTitle() === BRANCH_CODE_TITLE) item = it; });
  if (!item) {
    var t = form.addTextItem().setTitle(BRANCH_CODE_TITLE)
      .setHelpText('Only if you opened this form from a link that filled it in. Otherwise leave it empty.').setRequired(false);
    // move it to the end of the first section (just before the first page break), so it travels with the first page
    var items = form.getItems(), firstBreak = -1;
    for (var i = 0; i < items.length; i++) { if (items[i].getType() === FormApp.ItemType.PAGE_BREAK) { firstBreak = i; break; } }
    if (firstBreak >= 0) form.moveItem(t.getIndex(), firstBreak);
    item = t;
  }
  // prefilled-link base: build a response with a marker, take its URL, cut the marker off
  var marker = 'zzbranchcodezz';
  var url = form.createResponse().withItemResponse(item.asTextItem().createResponse(marker)).toPrefilledUrl();
  var base = url.slice(0, url.indexOf(marker));
  var entry = (base.match(/entry\.\d+=$/) || [''])[0];
  var clean = form.getPublishedUrl().replace(/\?.*$/, '') + '?usp=pp_url&' + entry;
  Logger.log('Prefill base (paste in the portal and registration.html): ' + clean);
  return clean;
}
