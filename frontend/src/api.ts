import axios from 'axios';

export const api = axios.create({
  baseURL: '/api',
  timeout: 30000,
});

export function getErrorMessage(err: any): string {
  return err?.response?.data?.detail || err?.message || 'Something went wrong';
}

export async function login(username: string, password: string) {
  const { data } = await api.post('/auth/login', { username, password });
  return data;
}
export async function getDashboard(borrowerId?: string) {
  return (await api.get('/dashboard/stats', { params: borrowerId ? { borrower_id: borrowerId } : {} })).data;
}
export async function getBorrowers() { return (await api.get('/borrowers')).data; }
export async function getBorrower(id: string) { return (await api.get(`/borrowers/${id}`)).data; }
export async function createBorrower(payload: any) { return (await api.post('/borrowers', payload)).data; }
export async function updateBorrower(id: string, payload: any) { return (await api.put(`/borrowers/${id}`, payload)).data; }

export async function getDocuments(borrowerId: string) { return (await api.get(`/documents/${borrowerId}`)).data; }
export async function uploadDocument(formData: FormData) {
  return (await api.post('/documents/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } })).data;
}
export async function extractDocument(docId: string) { return (await api.post(`/documents/${docId}/extract`)).data; }

export async function getTransactions(borrowerId: string) { return (await api.get(`/transactions/${borrowerId}`)).data; }
export async function updateTransaction(txnId: string, payload: any) { return (await api.patch(`/transactions/${txnId}`, payload)).data; }

export async function getRelationships(borrowerId: string) { return (await api.get(`/relationships/${borrowerId}`)).data; }
export async function updateRelationship(id: string, payload: any) { return (await api.patch(`/relationships/${id}`, payload)).data; }
export async function reconcile(borrowerId: string) { return (await api.post(`/relationships/${borrowerId}/reconcile`)).data; }

export async function getAnalysis(borrowerId: string) { return (await api.get(`/analysis/${borrowerId}`)).data; }

export async function getQueries(borrowerId: string) { return (await api.get(`/queries/${borrowerId}`)).data; }
export async function generateQueries(borrowerId: string) { return (await api.post(`/queries/${borrowerId}/generate`)).data; }
export async function updateQuery(id: string, payload: any) { return (await api.patch(`/queries/${id}`, payload)).data; }
export async function addQueryRemarks(queryId: string, payload: any) { return (await api.post(`/queries/${queryId}/remarks`, payload)).data; }
export async function regenerateQuery(queryId: string) { return (await api.post(`/queries/${queryId}/regenerate`)).data; }

export async function downloadQueries(format: 'csv' | 'excel' | 'pdf', params: { borrower_id?: string; status?: string }) {
  const res = await api.get('/queries/export', { params: { ...params, format }, responseType: 'blob' });
  const cd = res.headers?.['content-disposition'] || '';
  const m = /filename="?([^";]+)"?/i.exec(cd);
  const ext = format === 'excel' ? 'xlsx' : format;
  const filename = m?.[1] || `officer_queries.${ext}`;
  const blob = new Blob([res.data]);
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

export async function getScenarios(borrowerId: string) { return (await api.get(`/scenarios/${borrowerId}`)).data; }
export async function createScenario(payload: any) { return (await api.post('/scenarios', payload)).data; }

export async function getAudit(borrowerId?: string) { return (await api.get('/audit', { params: borrowerId ? { borrower_id: borrowerId } : {} })).data; }
export async function getKnowledge() { return (await api.get('/knowledge')).data; }
export async function getReport(borrowerId: string) { return (await api.get(`/report/${borrowerId}`)).data; }

export async function postVoiceClarification(formData: FormData) { return (await api.post('/voice/clarification', formData)).data; }
export async function guardrailCheck(message: string) {
  const fd = new FormData(); fd.append('message', message);
  return (await api.post('/guardrail/check', fd)).data;
}

export async function traceChat(borrowerId: string, question: string) {
  return (await api.post('/chat/trace', { borrower_id: borrowerId, question })).data;
}
export async function getReportsAnalytics(params: any) {
  return (await api.get('/reports/analytics', { params })).data;
}

export async function downloadReport(format: 'csv' | 'excel' | 'pdf', params: any) {
  const res = await api.get('/reports/export', { params: { ...params, format }, responseType: 'blob' });
  // derive filename from content-disposition
  const cd = res.headers?.['content-disposition'] || '';
  const m = /filename="?([^";]+)"?/i.exec(cd);
  const filename = m?.[1] || `gramafin_report.${format === 'excel' ? 'xlsx' : format}`;
  const blob = new Blob([res.data]);
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}
