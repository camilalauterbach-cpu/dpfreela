export function hasWorkerEmail(worker: { email?: string | null }) {
  return Boolean(worker.email?.trim());
}

export function workerContactErrors(form: {
  email: string; zip_code: string; address: string; neighborhood: string; city: string; state: string;
}) {
  const errors: Record<string, string> = {};
  if (!hasWorkerEmail(form)) errors.email = "E-mail é obrigatório";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = "E-mail inválido";
  if (form.zip_code.replace(/\D/g, "").length !== 8) errors.zip_code = "Informe o CEP com 8 dígitos";
  if (!form.address.trim()) errors.address = "Endereço é obrigatório";
  if (!form.neighborhood.trim()) errors.neighborhood = "Bairro é obrigatório";
  if (!form.city.trim()) errors.city = "Cidade é obrigatória";
  if (!form.state.trim()) errors.state = "UF é obrigatória";
  return errors;
}