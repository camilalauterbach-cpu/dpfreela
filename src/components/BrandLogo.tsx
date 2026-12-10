type BrandLogoProps = {
  compactSymbol?: boolean;
  className?: string;
};

export function BrandLogo({ compactSymbol = false, className = '' }: BrandLogoProps) {
  const layout = compactSymbol ? 'simbolo' : 'compacta';
  return (
    <span className={`inline-flex items-center ${className}`}>
      <img className="block h-auto w-full dark:hidden" src={`/brand/marca/${layout}-ameixa.svg`} alt="DPFreela" />
      <img className="hidden h-auto w-full dark:block" src={`/brand/marca/${layout}-branca.svg`} alt="DPFreela" />
    </span>
  );
}
