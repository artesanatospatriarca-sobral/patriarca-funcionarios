const kinds = [
  { id: 'vacation', name: 'Férias' },
  { id: 'absence', name: 'Ausência' },
  { id: 'medical_certificate', name: 'Atestado' },
  { id: 'spontaneous_bonus', name: 'Bonificação espontânea' }
];
const vacationStatuses = [
  { id: 'scheduled', name: 'Programadas' },
  { id: 'taken', name: 'Gozadas' }
];
const extensions = new Map([
  ['application/pdf', 'pdf'],
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp']
]);
const dateLabel = value => value.split('-').reverse().join('/');
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const pageSize = 25;

function validateFile(file) {
  if (!file || !extensions.has(file.type) || !file.size || file.size > 10 * 1024 * 1024) {
    throw Error('Selecione um PDF, JPEG, PNG ou WebP de até 10 MB.');
  }
}

async function attach(api, certificate, id, file) {
  validateFile(file);
  const hash = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  const key = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
  const path = id + '/' + key + '.' + extensions.get(file.type);
  let response = await certificate(path, file);
  if (!response.ok) {
    // Uma tentativa anterior pode ter gravado o arquivo sem gravar o vínculo.
    response = await certificate(path);
    if (!response.ok) throw Error('Não foi possível enviar o arquivo.');
    await response.body?.cancel();
  }
  const rows = await api(
    'employee_events?id=eq.' + id + '&kind=eq.medical_certificate&attachment_path=is.null',
    'PATCH', { attachment_path: path }, { Prefer: 'return=representation' }
  );
  if (!rows.length) {
    const [saved] = await api('employee_events?select=attachment_path&id=eq.' + id);
    if (saved?.attachment_path !== path) throw Error('O registro já foi alterado. Atualize a consulta.');
  }
}

async function download(certificate, path, el) {
  const response = await certificate(path);
  if (!response.ok) throw Error('Não foi possível baixar o atestado.');
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const link = el('a', null, document.body);
  link.href = url;
  link.download = 'atestado.' + (extensions.get(blob.type) || 'bin');
  link.click();
  link.remove();
  setTimeout(() => window.URL.revokeObjectURL(url), 30000);
}

export async function employeeEvents(container, { api, certificate, el, button, field, select, run, openVacations }) {
  el('h2', 'Registros administrativos', container);
  const employees = await api('employees?select=id,name,active&order=name,id');
  const options = employees.map(employee => ({
    id: employee.id,
    name: employee.name + (employee.active ? '' : ' (desligado)')
  }));
  const employeeNames = new Map(options.map(employee => [employee.id, employee.name]));
  const form = el('form', null, el('article', null, container));
  el('h3', 'Novo registro', form);
  if(openVacations)button(form,'Programar férias e consultar saldos',openVacations);
  const employee = select(form, 'Funcionário', options);
  const kind = select(form, 'Tipo', kinds.filter(k=>k.id!=='vacation'));
  const start = field(form, 'Data inicial', 'date');
  const end = field(form, 'Data final', 'date');
  const vacationStatus = select(form, 'Situação das férias', vacationStatuses);
  const amount = field(form, 'Valor (R$)', 'number', '', '0.01');
  amount.min = '0.01';
  amount.max = '9999999999.99';
  const notes = field(form, 'Observações');
  const file = field(form, 'Anexo (PDF ou foto, até 10 MB)', 'file');
  file.accept = [...extensions.keys()].join(',');
  const save = el('button', 'Registrar', form);
  save.disabled = !options.length;
  const feedback = el('p', '', form);
  feedback.setAttribute('role', 'status');

  function updateFields() {
    const vacation = kind.value === 'vacation';
    const medical = kind.value === 'medical_certificate';
    const bonus = kind.value === 'spontaneous_bonus';
    const absence = kind.value === 'absence';
    start.labels[0].firstChild.textContent = bonus ? 'Data' : 'Data inicial';
    end.parentElement.hidden = bonus;
    end.required = vacation || medical;
    end.disabled = bonus;
    vacationStatus.parentElement.hidden = !vacation;
    amount.parentElement.hidden = !bonus;
    amount.required = bonus;
    amount.disabled = !bonus;
    notes.required = bonus || absence;
    notes.labels[0].firstChild.textContent = bonus ? 'Motivo' : absence ? 'Justificativa' : 'Observações';
    file.parentElement.hidden = !medical;
    file.required = medical;
  }

  kind.onchange = updateFields;
  start.onchange = () => { end.min = start.value; };
  updateFields();

  const history = el('article', null, container);
  el('h3', 'Histórico', history);
  const employeeFilter = select(history, 'Funcionário', [{ id: '', name: 'Todos' }, ...options]);
  const kindFilter = select(history, 'Tipo', [{ id: '', name: 'Todos' }, ...kinds]);
  const results = el('div', null, history);
  let page = 0;
  let historyEmployee = '';
  let historyKind = '';

  async function loadPage(nextPage) {
    const filters = new URLSearchParams({
      select: 'id,employee_id,kind,start_date,end_date,amount,notes,attachment_path,vacation_status',
      order: 'start_date.desc,id.desc', limit: pageSize + 1, offset: nextPage * pageSize
    });
    if (historyEmployee) filters.set('employee_id', 'eq.' + historyEmployee);
    if (historyKind) filters.set('kind', 'eq.' + historyKind);
    const rows = await api('employee_events?' + filters);
    page = nextPage;
    results.replaceChildren();
    if (!rows.length) el('p', 'Nenhum registro encontrado.', results);
    for (const row of rows.slice(0, pageSize)) {
      const entry = el('section', null, results);
      const label = kinds.find(item => item.id === row.kind)?.name;
      el('h4', label + ' — ' + (employeeNames.get(row.employee_id) || 'Funcionário'), entry);
      const period = dateLabel(row.start_date) + (row.end_date ? ' a ' + dateLabel(row.end_date) : '');
      el('p', period, entry);
      if (row.amount != null) el('p', brl.format(row.amount), entry);
      if (row.notes) el('p', row.notes, entry);
      if (row.kind === 'vacation') {
        const status = select(entry, 'Situação das férias', [
          { id: '', name: 'Não informada' }, ...vacationStatuses
        ]);
        status.value = row.vacation_status || '';
        const update = button(entry, 'Salvar situação', async () => {
          const saved = await api('employee_events?id=eq.' + row.id + '&kind=eq.vacation',
            'PATCH', { vacation_status: status.value }, { Prefer: 'return=representation' });
          if (!saved.length) throw Error('Não foi possível atualizar as férias.');
          await loadPage(page);
        });
        update.disabled = true;
        status.onchange = () => { update.disabled = !status.value || status.value === row.vacation_status; };
      }
      if (row.kind === 'medical_certificate') {
        if (row.attachment_path) {
          button(entry, 'Baixar atestado', () => download(certificate, row.attachment_path, el));
        } else {
          el('p', 'Anexo pendente', entry);
          const pending = field(entry, 'Enviar anexo', 'file');
          pending.accept = file.accept;
          button(entry, 'Vincular anexo', async () => {
            await attach(api, certificate, row.id, pending.files[0]);
            await loadPage(page);
          });
        }
      }
    }
    if (page > 0) button(results, 'Anterior', () => loadPage(page - 1));
    if (rows.length > pageSize) button(results, 'Próxima', () => loadPage(page + 1));
  }

  button(history, 'Consultar', () => {
    historyEmployee = employeeFilter.value;
    historyKind = kindFilter.value;
    return loadPage(0);
  });
  let draftId;
  let draftData;
  form.onsubmit = event => {
    event.preventDefault();
    run(async () => {
      feedback.textContent = '';
      const bonus = kind.value === 'spontaneous_bonus';
      const medical = kind.value === 'medical_certificate';
      const vacation = kind.value === 'vacation';
      const reason = notes.value.trim();
      if (!employee.value || !start.value) throw Error('Informe funcionário e data.');
      if (!bonus && end.value && end.value < start.value) throw Error('A data final deve ser igual ou posterior à inicial.');
      if ((bonus || kind.value === 'absence') && !reason) throw Error('Informe o motivo ou a justificativa.');
      const attachment = file.files[0];
      if (medical) validateFile(attachment);
      const data = {
        employee_id: employee.value,
        kind: kind.value,
        start_date: start.value,
        end_date: bonus ? null : end.value || null,
        vacation_status: vacation ? vacationStatus.value : null,
        amount: bonus ? amount.value : null,
        notes: reason || null
      };
      const serialized = JSON.stringify(data);
      if (draftData !== serialized) {
        draftId = crypto.randomUUID();
        draftData = serialized;
      }
      await api('employee_events?on_conflict=id', 'POST', { id: draftId, ...data },
        { Prefer: 'resolution=ignore-duplicates' });
      const id = draftId;
      draftData = undefined;
      form.reset();
      end.min = '';
      updateFields();
      if (medical) {
        try {
          await attach(api, certificate, id, attachment);
        } catch (error) {
          feedback.textContent = 'Atestado registrado. Conclua o envio do anexo no histórico.';
          await loadPage(0);
          throw error;
        }
      }
      feedback.textContent = 'Registro salvo.';
      await loadPage(0);
    });
  };
  await loadPage(0);
}
