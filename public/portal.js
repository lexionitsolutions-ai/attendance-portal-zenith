
    const CONFIG = {
      API_URL: "/api/members",
      SAVE_URL: "/api/attendance"
    };

    const state = {
      members: [],
      present: [],
      query: "",
      submitting: false,
      saving: new Set()
    };

    const els = {
      attendanceDate: document.getElementById("attendanceDate"),
      searchInput: document.getElementById("searchInput"),
      results: document.getElementById("results"),
      presentList: document.getElementById("presentList"),
      memberCount: document.getElementById("memberCount"),
      presentCount: document.getElementById("presentCount"),
      syncMembersBtn: document.getElementById("syncMembersBtn"),
      sendAttendanceBtn: document.getElementById("sendAttendanceBtn"),
      status: document.getElementById("status"),
      toast: document.getElementById("toast")
    };

    const drafts = new Map();
    let active = false;
    let checking = false;
    async function checkAccess(request=false) {
      const label=document.getElementById('label').value.trim();
      const notice=document.getElementById('notice');
      if (request===true && !label) { notice.textContent='Enter your name or device label first.'; return; }
      if (checking) return;
      checking = true;
      try {
        const res = await fetch('/api/devices',{...(request===true?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'request',label})}:{}),cache:'no-store',signal:AbortSignal.timeout(12000)});
        if (!res.ok) throw Error();
        const result = await res.json();
        if (!result.approved) {
          if (active) return location.reload();
          const status=result.status || 'unknown';
          document.getElementById('requestBox').hidden=status!=='unknown';
          notice.textContent=({
            pending:'Request sent. This page will open automatically when an administrator approves this browser.',
            revoked:'Access revoked. Your administrator can restore this browser in Attendance Device Management.',
            rejected:'Request declined. Contact your administrator to review this browser.',
            unknown:'Request permission to use attendance on this browser. Please do not enter phone numbers or member details.'
          })[status];
          document.getElementById('code').textContent = 'Code '+result.code.slice(0,8).toUpperCase();
        } else if (active) {
          document.getElementById('gate').hidden = true;
        } else {
          active = true;
          document.getElementById('gate').hidden = true;
          document.querySelector('main').style.display = '';
          init();
        }
      } catch {
        document.getElementById('notice').textContent = 'Unable to verify access. Check your connection and retry.';
        if (active) document.querySelector('main').style.display = 'none';
        document.getElementById('gate').hidden = false;
      } finally { checking = false; }
      if (active && document.getElementById('gate').hidden) document.querySelector('main').style.display = '';
    }
    document.getElementById('ask').onclick=()=>checkAccess(true);
    document.getElementById('retry').onclick = checkAccess;
    window.addEventListener('pageshow',checkAccess);
    document.addEventListener('visibilitychange',()=>{ if (!document.hidden) checkAccess(); });
    setInterval(()=>{ if (!document.hidden && (active || document.getElementById('requestBox').hidden)) checkAccess(); },20000);


    function init() {
      els.attendanceDate.value = toInputDate(new Date());
      els.searchInput.addEventListener("input", function () {
        state.query = els.searchInput.value.trim().toLowerCase();
        renderMembers();
      });
      els.attendanceDate.addEventListener("change", function () {
        if (!els.attendanceDate.value) els.attendanceDate.value = toInputDate(new Date());
        loadTodayAttendance();
      });
      els.syncMembersBtn.addEventListener("click", syncMembers);
      els.sendAttendanceBtn.addEventListener("click", sendAttendance);

      loadMembers();
      loadTodayAttendance();
    }

    function apiGet() {
      return fetch(CONFIG.API_URL, { cache: "no-store", signal: AbortSignal.timeout(30000) }).then(function (res) {
        if (res.status === 403) location.reload();
        if (!res.ok) throw new Error("Member list could not be refreshed. Please try Sync Members again.");
        return res.json();
      });
    }

    function loadMembers() {
      setStatus("Loading member list...");
      els.syncMembersBtn.disabled = true;
      apiGet("getAllMembers", {})
        .then(function (data) {
          if (!data.success) throw new Error(data.message || "Could not load members");
          state.members = data.members || [];

          refreshPresentMembers();
          renderMembers();
          setStatus("Synchronisation successfully completed. Members synced: " + state.members.length);
          showToast("Synchronisation successfully completed");
        })
        .catch(function (err) {
          state.members = [];
          renderMembers();
          if (!state.members.length) {
            els.results.innerHTML = '<div class="empty">Member list failed to load.</div>';
          }
          setStatus((state.members.length ? "Offline: showing last synced members. Expiry dates may have changed. " : "") + (err.message || String(err)));
        })
        .finally(function () {
          els.syncMembersBtn.disabled = false;
        });
    }

    function refreshPresentMembers() {
      const members = new Map(state.members.map(function (member) { return [member.admissionId, member]; }));
      state.present = state.present.map(function (entry) {
        const member = members.get(entry.admissionId);
        return member ? Object.assign({}, entry, { name: member.name, endDate: member.endDate }) : entry;
      });
      renderPresent();
    }

    function syncMembers() {
      loadMembers();
      showToast("Syncing members...");
    }

    function loadTodayAttendance() {
      state.present = readStoredAttendance();
      refreshPresentMembers();
      renderMembers();
    }

    function renderMembers() {
      const presentIds = new Set(state.present.map(function (member) {
        return String(member.admissionId || "").toLowerCase();
      }));

      const filtered = state.members.filter(function (member) {
        const haystack = (member.name + " " + member.admissionId).toLowerCase();
        return !state.query || haystack.includes(state.query);
      });

      els.memberCount.textContent = String(state.members.length);

      if (!filtered.length) {
        els.results.innerHTML = '<div class="empty">No matching member found.</div>';
        return;
      }

      els.results.innerHTML = filtered.map(function (member) {
        const alreadyPresent = presentIds.has(String(member.admissionId || "").toLowerCase());
        const disabled = alreadyPresent || state.saving.has(member.admissionId);
        const statusClass = getEndDateClass(member.endDate);

        return [
          '<div class="member-row">',
            '<div class="member-main">',
              '<div class="member-name">' + escapeHtml(member.name) + '</div>',
              '<div class="meta">',
                '<span class="pill">' + escapeHtml(member.admissionId) + '</span>',
                '<span class="pill ' + statusClass + '">End: ' + escapeHtml(member.endDate || "Not available") + (statusClass === "expired" ? " · Expired" : statusClass === "ending" ? " · Ending soon" : "") + '</span>',
              '</div>',
            '</div>',
            '<button class="add-btn" type="button" data-id="' + escapeHtml(member.admissionId) + '" ' + (disabled ? "disabled" : "") + ' title="Add attendance">+</button>',
          '</div>'
        ].join("");
      }).join("");

      els.results.querySelectorAll(".add-btn").forEach(function (button) {
        button.addEventListener("click", function () {
          const member = state.members.find(function (item) {
            return item.admissionId === button.dataset.id;
          });
          if (member) addAttendance(member);
        });
      });
    }

    function renderPresent() {
      els.presentCount.textContent = String(state.present.length);
      els.sendAttendanceBtn.disabled = state.submitting || !state.present.length;

      if (!state.present.length) {
        els.presentList.innerHTML = '<div class="empty">No attendance added yet.</div>';
        return;
      }

      els.presentList.innerHTML = [
        '<table class="present-table">',
          '<thead>',
            '<tr>',
              '<th class="id-col">ID</th>',
              '<th>Name</th>',
              '<th class="end-col">End Date</th>',
              '<th class="delete-col"></th>',
            '</tr>',
          '</thead>',
          '<tbody>',
          state.present.map(function (member) {
            const statusClass = getEndDateClass(member.endDate);
            const rowClass = statusClass === "expired" ? "expired-row" : statusClass === "ending" ? "ending-row" : "";
            return [
              '<tr class="' + rowClass + '">',
                '<td>' + escapeHtml(member.admissionId) + '</td>',
                '<td>' + escapeHtml(member.name) + '</td>',
                '<td>' + escapeHtml(member.endDate) + '</td>',
                '<td class="delete-col"><button class="delete-btn" type="button" data-id="' + escapeHtml(member.admissionId) + '" title="Delete">x</button></td>',
              '</tr>'
            ].join("");
          }).join(""),
          '</tbody>',
        '</table>'
      ].join("");

      els.presentList.querySelectorAll(".delete-btn").forEach(function (button) {
        button.addEventListener("click", function () {
          deleteAttendance(button.dataset.id);
        });
      });
    }

    function deleteAttendance(admissionId) {
      if (state.submitting) return;
      state.present = state.present.filter(function (member) {
        return String(member.admissionId || "").toLowerCase() !== String(admissionId || "").toLowerCase();
      });
      writeStoredAttendance();
      renderPresent();
      renderMembers();
      showToast("Attendance deleted");
    }

    async function sendAttendance() {
      if (state.submitting) return;
      if (!state.present.length) {
        showToast("No attendance to send");
        return;
      }

      if (state.present.some(member => !member.name)) {
        showToast("Wait for member names to load or tap Sync Members.");
        return;
      }
      const date = displayDateFromInput(els.attendanceDate.value);
      const day = getDayName(els.attendanceDate.value);
      const lines = state.present.map(function (member, index) {
        return (index + 1) + ". " + cleanText(member.name)
          + "\n   ID: " + cleanText(member.admissionId)
          + "\n   End Date: " + (cleanText(member.endDate) || "Not available");
      });

      const message = [
        "ZENITH FITNESS ATTENDANCE",
        "-------------------------",
        "",
        "Date: " + date,
        "Day: " + day,
        "Present Members: " + state.present.length,
        "",
        "MEMBER LIST",
        "-----------",
        lines.join("\n\n")
      ].join("\n");

      // Reserve a tab during the click so mobile browsers allow WhatsApp after saving.
      const shareWindow = window.open("about:blank", "_blank");
      if (shareWindow) shareWindow.opener = null;
      state.submitting = true;
      els.sendAttendanceBtn.disabled = true;
      els.sendAttendanceBtn.textContent = "Saving...";
      els.attendanceDate.disabled = true;
      setStatus("Saving afternoon attendance...");
      try {
        const response = await fetch(CONFIG.SAVE_URL, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ date: els.attendanceDate.value, admissionIds: state.present.map(function (member) { return member.admissionId; }) }),
          signal: AbortSignal.timeout(30000)
        });
        if (response.status === 403) location.reload();
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "Attendance could not be saved. Please try again.");
        setStatus("Afternoon attendance saved successfully. Opening WhatsApp...");
        showToast("Attendance saved successfully");
        const shareUrl = "https://wa.me/918999699811?text=" + encodeURIComponent(message);
        if (shareWindow && !shareWindow.closed) shareWindow.location.replace(shareUrl);
        else window.location.assign(shareUrl);
        state.present = [];
        writeStoredAttendance();
      } catch (error) {
        if (shareWindow && !shareWindow.closed) shareWindow.close();
        setStatus(error.message || "Attendance could not be saved. Your local list is kept. Please try again.");
        showToast("Not saved. Your local attendance is kept. Please retry.");
      } finally {
        state.submitting = false;
        els.attendanceDate.disabled = false;
        els.sendAttendanceBtn.textContent = "Save and Send";
        renderPresent();
        renderMembers();
      }
    }

    function getDayName(inputValue) {
      const date = new Date(inputValue + "T00:00:00");
      return date.toLocaleDateString("en-IN", { weekday: "long" });
    }

    function addAttendance(member) {
      if (state.submitting) return;
      state.saving.add(member.admissionId);
      renderMembers();

      const alreadyPresent = state.present.some(function (item) {
        return String(item.admissionId || "").toLowerCase() === String(member.admissionId || "").toLowerCase();
      });

      if (!alreadyPresent) {
        state.present.push({
          date: displayDateFromInput(els.attendanceDate.value),
          admissionId: member.admissionId,
          name: member.name,
          endDate: member.endDate,
          markedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        });
        writeStoredAttendance();
      }

      state.saving.delete(member.admissionId);
      renderPresent();
      renderMembers();
      showToast(alreadyPresent ? "Already added for this date" : "Attendance added locally");
    }

    function storageKey() {
      return "zenith-attendance-draft-v1-" + els.attendanceDate.value;
    }

    function readStoredAttendance() {
      const key = storageKey();
      if (drafts.has(key)) return drafts.get(key);
      try {
        const ids = JSON.parse(localStorage.getItem(key) || "[]");
        return ids.map(admissionId => ({ admissionId, name: "", endDate: "" }));
      } catch {
        setStatus("Could not restore attendance. Check browser storage.");
        return [];
      }
    }

    function writeStoredAttendance() {
      const key = storageKey();
      drafts.set(key,state.present);
      try {
        if (state.present.length) {
          localStorage.setItem(key, JSON.stringify(state.present.map(member => member.admissionId)));
        } else {
          localStorage.removeItem(key);
        }
      } catch {
        setStatus("Browser storage unavailable. Changes may be lost on refresh.");
      }
    }

    function getEndDateClass(dateText) {
      const date = parseDisplayDate(dateText);
      if (!date) return "";

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const daysLeft = Math.round((date - today) / 86400000);

      if (daysLeft < 0) return "expired";
      if (daysLeft <= 5) return "ending";
      return "active";
    }

    function parseDisplayDate(value) {
      const match = String(value || "").trim().match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
      if (!match) return null;
      return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
    }

    function toInputDate(value) {
      const date = new Date(value);
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return year + "-" + month + "-" + day;
    }

    function displayDateFromInput(value) {
      const parts = String(value || "").split("-");
      if (parts.length !== 3) return "";
      return parts[2] + "-" + parts[1] + "-" + parts[0];
    }

    function setStatus(message) {
      els.status.textContent = message || "";
    }

    function showToast(message) {
      els.toast.textContent = message;
      els.toast.classList.add("show");
      window.clearTimeout(showToast.timer);
      showToast.timer = window.setTimeout(function () {
        els.toast.classList.remove("show");
      }, 2200);
    }

    function escapeHtml(value) {
      return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    }

    function cleanText(value) {
      return String(value || "").replace(/\s+/g, " ").trim();
    }
  
