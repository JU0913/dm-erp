export const CALENDAR_NAME = '디엠 ERP 일정';

/**
 * 관리자가 자기 구글 계정의 Apps Script에 붙여 넣는 코드.
 * ERP가 보낸 목록과 캘린더를 견주어 새 일은 넣고, 끝났거나 날짜가 바뀐 일은 지운다.
 * 자기가 만든 캘린더에서 ERP 표시가 있는 일정만 건드린다.
 * ERP가 물으면(read) 직접 넣은 일정의 제목과 날짜만 돌려준다. 메모, 장소, 참석자는 돌려주지 않는다.
 */
export const CALENDAR_SCRIPT = `// 디엠 ERP와 구글 캘린더를 잇는 코드입니다(2판). 고치지 말고 그대로 쓰세요.
var NAME = '${CALENDAR_NAME}';
var VERSION = 2;
var MAX = 1500; // 한 번에 가져오는 일정 수
var LIMIT = 20; // 한 번에 바꾸는 일정 수. 남으면 ERP가 이어서 다시 보냅니다.

function doPost(e) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return reply({ ok: false, error: 'busy' });
  try {
    return reply(sync(JSON.parse(e.postData.contents)));
  } catch (error) {
    return reply({ ok: false, error: String(error) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return ContentService.createTextOutput('디엠 ERP 연결용 주소입니다. 이 주소를 ERP에 붙여 넣으세요.');
}

function reply(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}

function at(day, time) {
  var d = day.split('-').map(Number);
  var t = (time || '00:00').split(':').map(Number);
  return new Date(d[0], d[1] - 1, d[2], t[0], t[1]);
}

function erpCalendar() {
  var store = PropertiesService.getScriptProperties();
  var id = store.getProperty('calendar');
  var calendar = id && CalendarApp.getCalendarById(id);
  if (calendar) return calendar;
  calendar = CalendarApp.createCalendar(NAME, { timeZone: 'Asia/Seoul' });
  store.setProperty('calendar', calendar.getId());
  return calendar;
}

function sync(body) {
  if (Session.getScriptTimeZone() !== 'Asia/Seoul') return { ok: false, error: 'zone' };
  var calendar = erpCalendar();
  if (body.check) return { ok: true, version: VERSION };
  if (body.read) return read(body, calendar);
  var wanted = {};
  body.events.forEach(function (x) { wanted[x.key] = x; });
  var result = { ok: true, added: 0, removed: 0, left: 0 };
  var room = LIMIT;
  calendar.getEvents(at(body.today), at(body.until)).forEach(function (event) {
    var key = event.getTag('erp');
    if (!key) return; // 직접 넣은 일정은 그대로 둡니다.
    if (wanted[key]) { delete wanted[key]; return; }
    if (room-- > 0) { event.deleteEvent(); result.removed += 1; } else result.left += 1;
  });
  Object.keys(wanted).forEach(function (key) {
    if (room-- <= 0) { result.left += 1; return; }
    add(calendar, wanted[key]);
    result.added += 1;
  });
  return result;
}

function two(n) { return (n < 10 ? '0' : '') + n; }
function dayText(d) { return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }

// 직접 넣은 일정의 제목과 날짜를 ERP에 알려 줍니다. 아무것도 고치지 않습니다.
function read(body, erp) {
  var list = [];
  var skip = body.skip || [];
  var sources = [erp];
  if (body.mine) sources.push(CalendarApp.getDefaultCalendar());
  sources.forEach(function (calendar, n) {
    calendar.getEvents(at(body.from), at(body.to)).forEach(function (event) {
      if (list.length >= MAX) return;
      var title = event.getTitle();
      if (skip.some(function (word) { return title.indexOf(word) >= 0; })) return;
      if (n === 0 && event.getTag('erp')) return; // ERP가 보낸 일정은 되돌려 보내지 않습니다.
      if (String(event.getMyStatus()) === 'NO') return; // 거절한 초대
      var all = event.isAllDayEvent();
      var start = all ? event.getAllDayStartDate() : event.getStartTime();
      var end = all ? event.getAllDayEndDate() : event.getEndTime();
      var last = new Date(Math.max(start.getTime(), end.getTime() - 1));
      list.push({ id: event.getId(), title: title, day: dayText(start), last: dayText(last), time: all ? null : two(start.getHours()) + ':' + two(start.getMinutes()), mine: n === 1 });
    });
  });
  return { ok: true, events: list };
}

function add(calendar, x) {
  var event;
  if (x.time) {
    var start = at(x.day, x.time);
    event = calendar.createEvent(x.title, start, new Date(start.getTime() + 3600000));
  } else if (x.end) {
    event = calendar.createAllDayEvent(x.title, at(x.day), at(x.end));
  } else {
    event = calendar.createAllDayEvent(x.title, at(x.day));
  }
  try {
    event.setTag('erp', x.key);
    event.setDescription(x.note);
    if (x.high) event.setColor(CalendarApp.EventColor.RED);
    event.removeAllReminders();
    x.remind.forEach(function (minutes) { event.addPopupReminder(minutes); });
  } catch (error) {
    event.deleteEvent(); // 반쯤 만든 일정은 남기지 않습니다.
    throw error;
  }
}
`;
