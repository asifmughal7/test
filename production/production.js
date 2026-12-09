(() => {
    const DELAY_DAYS = 3;

    function getTotalDoors(order) {
        return (Number(order?.flatDoors) || 0) + (Number(order?.uDoors) || 0);
    }

    function getDaysElapsed(createdAt) {
        const ts = typeof createdAt === 'number' ? createdAt : Date.parse(createdAt || '');
        if (!ts || Number.isNaN(ts)) return 0;
        return Math.floor((Date.now() - ts) / 86400000);
    }

    function calcOrderPercent(order) {
        const tot = getTotalDoors(order);
        if (tot <= 0) return 0;
        const remF = Math.max(0, Number(order?.remF) || 0);
        const remG = Math.max(0, Number(order?.remG) || 0);
        const remK = Math.max(0, Number(order?.remK) || 0);
        const remL = Math.max(0, Number(order?.remL) || 0);

        const doneF = Math.max(0, (Number(order?.flatDoors) || 0) - remF);
        const doneG = Math.max(0, (Number(order?.uDoors) || 0) - remG);
        const doneK = Math.max(0, (tot * 2.5) - remK);
        const doneL = Math.max(0, (tot * 5) - remL);

        const totalUnits = (Number(order?.flatDoors) || 0) + (Number(order?.uDoors) || 0) + (tot * 2.5) + (tot * 5);
        if (totalUnits <= 0) return 0;
        const doneUnits = doneF + doneG + doneK + doneL;
        return Math.min(100, Math.max(0, Math.round((doneUnits / totalUnits) * 100)));
    }

    window.saveTableRowNumbers = async function (orderId) {
        const state = window.__ajState;
        if (!state) return;
        const ord = (state.production || []).find(o => String(o.id) === String(orderId));
        if (!ord) return;

        const fVal = Math.max(0, Number(document.getElementById(`tbl-remF-${orderId}`)?.value) || 0);
        const gVal = Math.max(0, Number(document.getElementById(`tbl-remG-${orderId}`)?.value) || 0);
        const kVal = Math.max(0, Number(document.getElementById(`tbl-remK-${orderId}`)?.value) || 0);
        const lVal = Math.max(0, Number(document.getElementById(`tbl-remL-${orderId}`)?.value) || 0);

        ord.remF = fVal;
        ord.remG = gVal;
        ord.remK = kVal;
        ord.remL = lVal;

        window.renderAll?.();
        window.__ajToast?.(`تم تحديث أرقام ملف #${ord.fileNo}`);
        await window.syncDoc?.('production', ord);
    };

    window.pushClientToProduction = async function (clientId) {
        const state = window.__ajState;
        if (!state) return;
        const cli = (state.clients || []).find(c => String(c.id) === String(clientId));
        if (!cli) return;

        const exists = (state.production || []).some(o => String(o.fileNo).toLowerCase() === String(cli.fileNo).toLowerCase());
        if (exists) {
            window.__ajToast?.(`الملف #${cli.fileNo} موجود بالفعل في تحت التصنيع`, 'warn');
            return;
        }

        const tot = (Number(cli.flatDoors) || 0) + (Number(cli.uDoors) || 0);
        const prodObj = {
            id: `prod_${cli.fileNo}_${Date.now()}`,
            fileNo: cli.fileNo,
            clientName: cli.clientName,
            color: cli.color || '-',
            flatDoors: Number(cli.flatDoors) || 0,
            uDoors: Number(cli.uDoors) || 0,
            flatColors: Array.isArray(cli.flatColors) ? cli.flatColors : [],
            uColors: Array.isArray(cli.uColors) ? cli.uColors : [],
            remF: Number(cli.flatDoors) || 0,
            remG: Number(cli.uDoors) || 0,
            remK: Number((tot * 2.5).toFixed(2)),
            remL: Number((tot * 5).toFixed(2)),
            stageColors: window.__ajBuildInitialStageColorMap ? window.__ajBuildInitialStageColorMap(cli) : {},
            createdAt: Date.now()
        };

        state.production.unshift(prodObj);
        window.renderAll();
        window.__ajToast?.(`تم إرسال ملف #${cli.fileNo} إلى تحت التصنيع`);
        await window.syncDoc?.('production', prodObj);
    };

    window.handleQuickFetch = async function (e) {
        e.preventDefault();
        const inp = document.getElementById('quick-file-input');
        const fileNo = String(inp?.value || '').trim();
        if (!fileNo) return;

        const cli = (window.__ajState?.clients || []).find(c => String(c.fileNo || '').trim().toLowerCase() === fileNo.toLowerCase());
        if (!cli) {
            window.__ajToast?.(`لم يتم العثور على ملف رقم (${fileNo}) في العملاء`, 'err');
            return;
        }

        await window.pushClientToProduction(cli.id);
        if (inp) inp.value = '';
    };

    window.renderProduction = function () {
        const state = window.__ajState;
        if (!state) return;

        const q = String(document.getElementById('prod-search')?.value || '').trim().toLowerCase();
        const filterVal = String(document.getElementById('prod-filter')?.value || 'all');

        const list = (Array.isArray(state.production) ? state.production : []).filter(o => {
            const pct = calcOrderPercent(o);
            const isDelayed = pct < 100 && getDaysElapsed(o.createdAt) >= DELAY_DAYS;
            if (filterVal === 'ready' && pct < 100) return false;
            if (filterVal === 'active' && pct >= 100) return false;
            if (filterVal === 'delayed' && !isDelayed) return false;
            if (!q) return true;
            const fMatch = String(o.fileNo || '').toLowerCase().includes(q);
            const nMatch = String(o.clientName || '').toLowerCase().includes(q);
            const cMatch = (window.__ajGetColorSummaryText ? window.__ajGetColorSummaryText(o) : (o.color || '')).toLowerCase().includes(q);
            return fMatch || nMatch || cMatch;
        });

        const cardsEl = document.getElementById('prod-cards');
        if (cardsEl) {
            cardsEl.innerHTML = list.map(o => {
                const pct = calcOrderPercent(o);
                const tot = getTotalDoors(o);
                const days = getDaysElapsed(o.createdAt);
                const isDelayed = pct < 100 && days >= DELAY_DAYS;
                return `
                <div class="bg-white rounded-2xl p-4 border-2 ${isDelayed ? 'card-delay-blink border-red-500 bg-red-50/40' : 'border-slate-200'} shadow-sm space-y-2.5">
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            <span class="px-2.5 py-0.5 rounded-full bg-slate-900 text-amber-300 text-xs font-black">#${o.fileNo}</span>
                            ${isDelayed ? `<span class="px-2 py-0.5 rounded-full bg-red-600 text-white text-[11px] font-black">متأخر (${days} أيام)</span>` : ''}
                        </div>
                        <span class="text-xs font-black ${pct >= 100 ? 'text-emerald-600' : 'text-blue-700'}">${pct}% جاهز</span>
                    </div>
                    <h3 class="text-base font-black text-slate-900">${o.clientName}</h3>
                    ${window.__ajRenderColorChipsHtml ? window.__ajRenderColorChipsHtml(o) : `<div class="text-xs font-bold">${o.color || '-'}</div>`}
                    <div class="text-xs font-bold text-slate-600">
                        فلات: ${o.flatDoors || 0} (متبقي: ${o.remF ?? 0}) | U: ${o.uDoors || 0} (متبقي: ${o.remG ?? 0})
                    </div>
                    <div class="text-xs font-bold text-slate-500">
                        حلق متبقي: ${o.remK ?? 0} | برواز متبقي: ${o.remL ?? 0} | إجمالي الأبواب: ${tot}
                    </div>
                </div>`;
            }).join('') || '<div class="col-span-full text-center text-slate-500 py-6 font-bold">لا توجد طلبات مطابقة في تحت التصنيع</div>';
        }

        const tbody = document.getElementById('prod-tbody');
        if (tbody) {
            tbody.innerHTML = list.map(o => {
                const pct = calcOrderPercent(o);
                const days = getDaysElapsed(o.createdAt);
                const isDelayed = pct < 100 && days >= DELAY_DAYS;
                const numCls = 'w-16 px-1.5 py-1 rounded border border-slate-300 text-center font-black bg-white';
                return `
                <tr class="${isDelayed ? 'bg-red-50' : ''}">
                    <td class="py-2 px-2.5 font-black">#${o.fileNo}</td>
                    <td class="py-2 px-3 text-right font-extrabold">${o.clientName}</td>
                    <td class="py-2 px-2">${window.__ajGetColorSummaryText ? window.__ajGetColorSummaryText(o) : (o.color || '-')}</td>
                    <td class="py-2 px-2">${o.flatDoors || 0}</td>
                    <td class="py-2 px-2">${o.uDoors || 0}</td>
                    <td class="py-2 px-2"><input id="tbl-remF-${o.id}" type="number" step="0.5" min="0" value="${o.remF ?? 0}" class="${numCls}" /></td>
                    <td class="py-2 px-2"><input id="tbl-remG-${o.id}" type="number" step="0.5" min="0" value="${o.remG ?? 0}" class="${numCls}" /></td>
                    <td class="py-2 px-2"><input id="tbl-remK-${o.id}" type="number" step="0.5" min="0" value="${o.remK ?? 0}" class="${numCls}" /></td>
                    <td class="py-2 px-2"><input id="tbl-remL-${o.id}" type="number" step="0.5" min="0" value="${o.remL ?? 0}" class="${numCls}" /></td>
                    <td class="py-2 px-2">-</td>
                    <td class="py-2 px-2">-</td>
                    <td class="py-2 px-2">-</td>
                    <td class="py-2 px-2">-</td>
                    <td class="py-2 px-2">-</td>
                    <td class="py-2 px-2 font-black">${pct}%</td>
                    <td class="py-2 px-2">${isDelayed ? `متأخر (${days}ي)` : (pct >= 100 ? 'جاهز' : 'قيد التنفيذ')}</td>
                    <td class="py-2 px-3 whitespace-nowrap">
                        <button type="button" onclick="window.saveTableRowNumbers('${o.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black">حفظ</button>
                    </td>
                    <td class="py-2 px-3">-</td>
                    <td class="py-2 px-3">-</td>
                </tr>`;
            }).join('');
        }
    };
})();
