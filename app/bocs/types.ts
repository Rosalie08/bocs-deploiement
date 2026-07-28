export type Besoin = { t: string; c: string };
export type SDItem = { s: string; n: string };

export type SD0 = { status: string; besoins: Besoin[]; next: string; notes: string };
export type SDN = { copro?: string[]; items: Record<string, SDItem>; notes: string; next: string };

export type Pil = {
  id: string; // sigle, used as the display/lookup key everywhere
  full: string;
  status: string;
  etape: number;
  sd: Record<number, SD0 | SDN>;
};

export type Task = {
  id: string;
  title: string;
  desc: string;
  min: string | null;
  step: string;
  ass: string | null;
  pri: string;
  due: string | null;
  status: string;
};
