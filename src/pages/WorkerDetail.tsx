import { useEffect, useState } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useWorker } from "@/hooks/useWorkers";
import { useAuth } from "@/contexts/AuthContext";
import { formatCpf, formatPhone } from "@/lib/validators";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Pencil, Loader2, Trash2 } from "lucide-react";
import { DeleteConfirmDialog } from "@/components/DeleteConfirmDialog";
import { useDeleteRecord } from "@/hooks/useDeleteRecord";
import { WorkerPaymentHistoryList } from "@/components/workers/WorkerPaymentHistoryList";
import { WorkerPhoto } from "@/components/workers/WorkerPhoto";
import { DocumentChecklist } from "@/components/workers/DocumentChecklist";
import { DpReadinessBadge } from "@/components/workers/DpReadinessBadge";
import { WorkerLinksList } from "@/components/links/WorkerLinksList";
import { SstQualificationsPanel } from "@/components/workers/sst/SstQualificationsPanel";
import { WorkerCompletionChecklist } from "@/components/workers/WorkerCompletionChecklist";
import { CompanyRegistryDetails } from "@/components/workers/CompanyRegistryDetails";
import { registryForCnpj } from "@/lib/cnpj-lookup";
import { hasCompleteCnpjDeclaration } from "@/lib/worker-cnpj";

export default function WorkerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get("tab") || "dados";
  const [activeTab, setActiveTab] = useState<string>(urlTab);
  // Sync activeTab quando a URL muda (ex.: botão "Gerenciar na aba Documentos"
  // navega de dentro do painel SST para ?tab=documentos&document_type_id=...).
  useEffect(() => {
    if (urlTab !== activeTab) setActiveTab(urlTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlTab]);
  const { data: worker, isLoading } = useWorker(id);
  const { hasAnyRole } = useAuth();
  const canEdit = hasAnyRole(["admin", "manager", "operator"]);
  const canDelete = hasAnyRole(["admin", "manager"]);
  const { deleteRecord, isDeleting } = useDeleteRecord("workers", ["workers", "worker", "dashboard-counts"]);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  const { data: docs } = useQuery({
    queryKey: ["worker-documents", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("worker_documents")
        .select("*")
        .eq("worker_id", id!)
        .is("deleted_at", null);
      if (error) throw error;
      return data;
    },
  });

  const { data: registrationOrigins } = useQuery({
    queryKey: ["worker-registration-origins", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("worker_registration_submissions")
        .select("id, event_id, status, created_at, events:event_id(name)")
        .eq("worker_id", id!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  if (isLoading) {
    return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>;
  }

  if (!worker) {
    return <p className="py-8 text-center text-muted-foreground">Trabalhador não encontrado.</p>;
  }

  const w = worker as any;
  const companyRegistry = registryForCnpj(worker.company_registry, worker.cnpj || "");

  const info = (label: string, value: string | null | undefined, mono = false) => (
    <div className="min-w-0 space-y-0.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`break-words text-sm font-medium text-grafite ${mono ? "tabular" : ""}`}>{value || "—"}</p>
    </div>
  );

  const boolInfo = (label: string, value: boolean) => (
    <div className="space-y-0.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm">{value ? "Sim" : "Não"}</p>
    </div>
  );

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-col gap-2 rounded-xl border border-hairline border-l-2 border-l-uva bg-card p-4 shadow-card sm:p-5">
        <div className="flex items-start gap-2 sm:gap-4">
          <Button variant="ghost" size="icon" className="shrink-0" aria-label="Voltar aos trabalhadores" onClick={() => navigate("/workers")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <WorkerPhoto workerId={worker.id} workerName={worker.full_name} canEdit={canEdit} />
          <div className="min-w-0 flex-1 space-y-3 pt-1">
            <div className="space-y-1">
              <h1 className="break-words font-heading text-2xl font-bold leading-tight text-grafite sm:text-3xl">{worker.full_name}</h1>
              {worker.nickname && <p className="break-words text-lg sm:text-xl font-semibold leading-snug text-destructive">{worker.nickname}</p>}
            </div>
        <div className="flex flex-wrap items-center gap-2">
          <DpReadinessBadge worker={w} />
          {canEdit && (
            <Button size="sm" variant="outline" onClick={() => navigate(`/workers/${id}/edit`)}>
              <Pencil className="mr-1 h-3 w-3" /> Editar
            </Button>
          )}
          {canDelete && (
            <Button size="sm" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" aria-label="Excluir trabalhador" onClick={() => setShowDeleteDialog(true)}>
              <Trash2 className="h-3 w-3" />
            </Button>
          )}
        </div>
          </div>
        </div>

        <DeleteConfirmDialog
          open={showDeleteDialog}
          onOpenChange={setShowDeleteDialog}
          title="Excluir trabalhador"
          description={`Tem certeza que deseja excluir "${worker.full_name}"? Esta ação não pode ser desfeita.`}
          onConfirm={() => deleteRecord(worker.id, { onSuccess: () => navigate("/workers") })}
          isDeleting={isDeleting}
        />
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => {
          setActiveTab(v);
          const next = new URLSearchParams(searchParams);
          if (v === "dados") next.delete("tab");
          else next.set("tab", v);
          setSearchParams(next, { replace: true });
        }}
        className="w-full"
      >
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="dados">Dados</TabsTrigger>
          <TabsTrigger value="documentos">Documentos</TabsTrigger>
          <TabsTrigger value="sst">NRs e Certificações</TabsTrigger>
          <TabsTrigger value="pagamento">Pagamento</TabsTrigger>
          <TabsTrigger value="vinculos">Vínculos</TabsTrigger>
        </TabsList>

        <TabsContent value="dados" className="space-y-4 mt-4">
          <WorkerCompletionChecklist workerId={worker.id} />

          {!!registrationOrigins?.length && (
            <Card className="overflow-hidden">
              <CardHeader className="border-b border-hairline bg-muted/20 py-4">
                <CardTitle className="text-base">Origem do cadastro</CardTitle>
                <p className="text-xs text-muted-foreground">
                  A ficha fica no cadastro principal. Estes são os eventos cujos formulários essa pessoa preencheu.
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                {registrationOrigins.map((submission: any) => (
                  <div key={submission.id} className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{submission.events?.name || "Evento não identificado"}</p>
                      <p className="text-xs text-muted-foreground">
                        Enviado em {new Date(submission.created_at).toLocaleDateString("pt-BR")} · {submission.status === "approved" ? "Aprovado" : submission.status === "rejected" ? "Recusado" : "Aguardando validação"}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" className="shrink-0" onClick={() => navigate(`/events/${submission.event_id}?tab=cadastros`)}>
                      Ver cadastro recebido
                    </Button>
                  </div>
                ))}
                <p className="text-xs text-muted-foreground">A alocação continua sendo feita separadamente na aba Vínculos.</p>
              </CardContent>
            </Card>
          )}

          {/* DP Readiness detail */}
          <Card className="overflow-hidden">
            <CardHeader className="border-b border-hairline bg-muted/20 py-4"><CardTitle className="text-base">Completude para DP</CardTitle></CardHeader>
            <CardContent>
              <DpReadinessBadge worker={w} showDetail />
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="border-b border-hairline bg-muted/20 py-4"><CardTitle className="text-base">Identificação eSocial</CardTitle></CardHeader>
            <CardContent className="grid gap-4 grid-cols-2 sm:grid-cols-3">
              {info("CPF", formatCpf(worker.cpf), true)}
              {info("Data de nascimento", worker.birth_date ? new Date(worker.birth_date + "T12:00:00").toLocaleDateString("pt-BR") : null)}
              {info("Sexo", worker.gender)}
              {info("Raça/Cor", w.race_color)}
              {info("Grau de instrução", w.education_level)}
              {info("Nome social", w.social_name)}
              {info("Nacionalidade", worker.nationality)}
              {info("Naturalidade", w.birth_city)}
              {info("UF da naturalidade", w.birth_state)}
              {info("País de nascimento", w.birth_country)}
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="border-b border-hairline bg-muted/20 py-4"><CardTitle className="text-base">Filiação</CardTitle></CardHeader>
            <CardContent className="grid gap-4 grid-cols-2">
              {info("Nome da mãe", w.mother_name)}
              {info("Nome do pai", w.father_name)}
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="border-b border-hairline bg-muted/20 py-4"><CardTitle className="text-base">Documentos numéricos</CardTitle></CardHeader>
            <CardContent className="grid gap-4 grid-cols-2 sm:grid-cols-3">
              {info("RG", worker.rg)}
              {info("Órgão emissor", w.rg_issuer)}
              {info("UF do RG", w.rg_state)}
              {info("Data de emissão do RG", w.rg_issue_date ? new Date(w.rg_issue_date + "T12:00:00").toLocaleDateString("pt-BR") : null)}
              {info("NIS/PIS/PASEP", w.nis_pis)}
              {info("CTPS número", w.ctps_number)}
              {info("CTPS série", w.ctps_series)}
              {info("CTPS UF", w.ctps_state)}
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="border-b border-hairline bg-muted/20 py-4"><CardTitle className="text-base">PCD / Reabilitado</CardTitle></CardHeader>
            <CardContent className="grid gap-4 grid-cols-2">
              {boolInfo("PCD", w.is_pcd)}
              {boolInfo("Reabilitado", w.is_rehabilitated)}
              {w.is_pcd && info("Tipo de deficiência", w.pcd_type)}
              {w.is_pcd && info("Observações PCD", w.pcd_notes)}
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="border-b border-hairline bg-muted/20 py-4"><CardTitle className="text-base">Pessoa jurídica e NRs declaradas</CardTitle></CardHeader>
            <CardContent className="grid gap-4 grid-cols-2 sm:grid-cols-3">
              {info("Possui CNPJ", w.cnpj_declared ? (w.has_cnpj ? "Sim" : "Não possui") : "Não informado")}
              {!hasCompleteCnpjDeclaration(w) && <div className="col-span-2 sm:col-span-3 space-y-2">
                <p className="text-sm text-destructive">Informação obrigatória pendente: CNPJ ou declaração Não possui.</p>
                {canEdit && <Button variant="outline" size="sm" onClick={() => navigate(`/workers/${worker.id}/edit`)}>Complementar CNPJ</Button>}
              </div>}
              {info("CNPJ", w.cnpj ? String(w.cnpj).replace(/\D/g, "").replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : null)}
              {info("Nome / razão social", w.company_name)}
              {companyRegistry && <div className="col-span-2 sm:col-span-3"><CompanyRegistryDetails value={companyRegistry} /></div>}
              <div className="col-span-2 sm:col-span-3">{info("NRs válidas declaradas", Array.isArray(w.declared_nrs) && w.declared_nrs.length ? w.declared_nrs.join(", ") + (w.declared_nr_other ? ` · Outra: ${w.declared_nr_other}` : "") : w.declared_nr_other || "Nenhuma declarada")}</div>
              <p className="col-span-2 sm:col-span-3 text-xs text-muted-foreground">Declaração feita no pré-cadastro; os certificados e suas validades são conferidos na aba NRs e Certificações.</p>
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="border-b border-hairline bg-muted/20 py-4"><CardTitle className="text-base">Contato</CardTitle></CardHeader>
            <CardContent className="grid gap-4 grid-cols-2">
              {info("Telefone principal", worker.phone_main ? formatPhone(worker.phone_main) : null)}
              {info("E-mail", worker.email)}
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="border-b border-hairline bg-muted/20 py-4"><CardTitle className="text-base">Endereço</CardTitle></CardHeader>
            <CardContent className="grid gap-4 grid-cols-2">
              {info("Endereço", worker.address)}
              {info("Bairro", worker.neighborhood)}
              {info("Cidade", worker.city)}
              {info("UF", worker.state)}
              {info("CEP", worker.zip_code ? String(worker.zip_code).replace(/^(\d{5})(\d{3})$/, "$1-$2") : null)}
            </CardContent>
          </Card>

          {(worker.shirt_size || worker.shoe_size || worker.blood_type || worker.allergies || worker.medical_conditions || worker.emergency_contact_name) && (
            <Card className="overflow-hidden">
              <CardHeader className="border-b border-hairline bg-muted/20 py-4"><CardTitle className="text-base">Informações operacionais</CardTitle></CardHeader>
              <CardContent className="grid gap-4 grid-cols-2 sm:grid-cols-3">
                {info("Camiseta", worker.shirt_size)}
                {info("Calçado", worker.shoe_size)}
                {info("Tipo sanguíneo", worker.blood_type)}
                <div className="col-span-2 sm:col-span-3">{info("Alergias", worker.allergies)}</div>
                <div className="col-span-2 sm:col-span-3">{info("Condições médicas", worker.medical_conditions)}</div>
                {info("Contato emergência", worker.emergency_contact_name)}
                {info("Tel. emergência", worker.emergency_contact_phone ? formatPhone(worker.emergency_contact_phone) : null)}
              </CardContent>
            </Card>
          )}

          {worker.notes && (
            <Card className="overflow-hidden">
              <CardHeader className="border-b border-hairline bg-muted/20 py-4"><CardTitle className="text-base">Observações</CardTitle></CardHeader>
              <CardContent>{info("", worker.notes)}</CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="documentos" className="mt-4">
          <DocumentChecklist workerId={worker.id} workerName={worker.full_name} workerCpf={worker.cpf} workerCnpj={w.cnpj} workerCompanyName={w.company_name} />
        </TabsContent>

        <TabsContent value="sst" className="mt-4">
          <SstQualificationsPanel workerId={worker.id} workerName={worker.full_name} />
        </TabsContent>

        <TabsContent value="pagamento" className="mt-4">
          <WorkerPaymentHistoryList
            workerId={worker.id}
            workerName={worker.full_name}
            onManageBankData={() => {
              setActiveTab("documentos");
              const next = new URLSearchParams(searchParams);
              next.set("tab", "documentos");
              setSearchParams(next, { replace: true });
            }}
          />
        </TabsContent>

        <TabsContent value="vinculos" className="mt-4">
          <WorkerLinksList workerId={worker.id} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
