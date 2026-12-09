const TOKEN_RE = /([a-f0-9]{36})$/i;

/** Turns an event name into a short, readable URL fragment: "RÉVEILLON DE FORTALEZA" -> "reveillon-de-fortaleza". */
export const slugifyEventName = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");

/** Link path for a public form: the event name comes first so the link identifies the event. */
export const eventFormPath = (name: string | null | undefined, token: string) => {
  const slug = name ? slugifyEventName(name) : "";
  return slug ? `/cadastro/${slug}-${token}` : `/cadastro/${token}`;
};

/** Reads the form token out of a link fragment, with or without the event-name prefix. */
export const tokenFromRef = (ref: string) => {
  const match = ref.match(TOKEN_RE);
  return match ? match[1] : ref;
};

/** Browser tab / share title for the public form. */
export const eventFormTitle = (name?: string | null) =>
  name ? `Cadastro — ${name} · DPfreela` : "Cadastro · DPfreela";
