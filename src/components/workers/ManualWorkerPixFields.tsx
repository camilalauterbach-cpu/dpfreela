import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { ManualPix, ManualPixType } from "@/lib/manual-worker-pix";

interface Props {
  value: ManualPix;
  hasCnpj: boolean;
  errors: Record<string, string>;
  onChange: (value: ManualPix) => void;
}

export function ManualWorkerPixFields({ value, hasCnpj, errors, onChange }: Props) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b border-hairline bg-muted/20 py-4"><CardTitle className="text-base">Dados para pagamento</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        <p className="text-sm text-muted-foreground">Contratações CLT são pagas em conta PF do empregado. Prestação de serviço por CNPJ usa os dados PJ informados.</p>
        {(hasCnpj ? ["pf", "pj"] as const : ["pf"] as const).map((owner) => {
          const typeField = owner === "pf" ? "pfType" : "pjType";
          const keyField = owner === "pf" ? "pfKey" : "pjKey";
          return <div key={owner} className={`space-y-4 rounded-lg border p-4 ${owner === "pf" ? "border-lavanda bg-lavanda/20" : "border-pessego bg-pessego/20"}`}>
            <div className="flex items-center justify-between gap-3 border-b border-hairline pb-3">
              <h2 className="font-heading text-sm font-semibold text-grafite">{owner === "pf" ? "Pessoa física" : "Pessoa jurídica"}</h2>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${owner === "pf" ? "bg-lavanda text-uva" : "bg-pessego text-tinta-ocre"}`}>{owner.toUpperCase()}</span>
            </div>
            <RadioGroup className="flex flex-wrap gap-4" value={value[`${owner}Modality`]}
              onValueChange={(modality) => onChange({ ...value, [`${owner}Modality`]: modality })}>
              <div className="flex items-center gap-2"><RadioGroupItem id={`${owner}-use-pix`} value="pix" /><Label htmlFor={`${owner}-use-pix`}>Pix {owner.toUpperCase()}</Label></div>
              <div className="flex items-center gap-2"><RadioGroupItem id={`${owner}-use-bank`} value="bank_account" /><Label htmlFor={`${owner}-use-bank`}>Conta bancária {owner.toUpperCase()}</Label></div>
            </RadioGroup>
            {value[`${owner}Modality`] === "bank_account" ? <div className="grid gap-3 sm:grid-cols-2">
              {(["Bank", "Agency", "Account"] as const).map((field) => {
                const name = `${owner}${field}` as const;
                const label = field === "Bank" ? "Banco" : field === "Agency" ? "Agência" : "Conta com dígito";
                return <div key={field} className="space-y-1">
                  <Label htmlFor={`${owner}-${field}`}>{label} {owner.toUpperCase()} *</Label>
                  <Input id={`${owner}-${field}`} value={value[name]} maxLength={field === "Bank" ? 100 : 20}
                    onChange={(e) => onChange({ ...value, [name]: e.target.value })} aria-invalid={!!errors[name]} />
                  {errors[name] && <p className="text-xs text-destructive">{errors[name]}</p>}
                </div>;
              })}
              <div className="space-y-1">
                <Label htmlFor={`${owner}-account-type`}>Tipo de conta {owner.toUpperCase()} *</Label>
                <Select value={value[`${owner}AccountType`]} onValueChange={(type) => onChange({ ...value, [`${owner}AccountType`]: type })}>
                  <SelectTrigger id={`${owner}-account-type`}><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="checking">Corrente</SelectItem><SelectItem value="savings">Poupança</SelectItem></SelectContent>
                </Select>
              </div>
            </div> :
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor={`${owner}-pix-type`}>Tipo de chave Pix {owner.toUpperCase()} *</Label>
                <Select value={value[typeField]} onValueChange={(type) => onChange({ ...value, [typeField]: type as ManualPixType })}>
                  <SelectTrigger id={`${owner}-pix-type`}><SelectValue placeholder="Selecione o tipo" /></SelectTrigger>
                  <SelectContent>
                    {owner === "pj" && <SelectItem value="cnpj">CNPJ</SelectItem>}
                    <SelectItem value="cpf">CPF</SelectItem>
                    <SelectItem value="phone">Telefone</SelectItem>
                    <SelectItem value="email">E-mail</SelectItem>
                    <SelectItem value="random">Aleatória</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${owner}-pix-key`}>Chave Pix {owner.toUpperCase()} *</Label>
                <Input id={`${owner}-pix-key`} value={value[keyField]} maxLength={100}
                  onChange={(e) => onChange({ ...value, [keyField]: e.target.value })}
                  aria-invalid={!!errors[keyField]} aria-describedby={errors[keyField] ? `${owner}-pix-error` : undefined} />
                {errors[keyField] && <p id={`${owner}-pix-error`} className="text-xs text-destructive">{errors[keyField]}</p>}
              </div>
            </div>}
          </div>;
        })}
        <p className="text-xs text-muted-foreground">Informe chaves já cadastradas no banco. CPF, CNPJ e telefone podem ser digitados com ou sem pontos e traços.</p>
      </CardContent>
    </Card>
  );
}