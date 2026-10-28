/** Confirmed spelling variants from the supplied customer workbook.
 * Distinct branches, similar personal names, Kaia/Kaio, and Manzo/Monza
 * intentionally remain separate.
 */
const customerGroups: Record<string, string[]> = {
  "3rd Street Donuts": ["3rd street donut", "3rd street donuts"],
  "4B Coffee": ["4b", "4b cafe", "4b coffe", "4b coffee"],
  "Açaí Spot": ["Acai spot", "Acai apot"],
  "Açaí Dose": ["Acai dose", "Acai does"],
  "Alala Cafe": ["Alala", "Alala cafe"],
  "Alshaheen Coffee": ["Alshaheen cafe", "Alshaheen coffee"],
  "Arba": ["ARBA", "Arba"],
  "Beans 92": ["Beans92", "Beans 92"],
  "BTW": ["Btw", "BTW"],
  "Cakery": ["Cakery", "Cakery cafe"],
  "Coffeol": ["Coffeol", "Coffeeol"],
  "Dhareez Cafe": ["Dahreez cafe", "Dhareez cafe"],
  "Eternal Horizon Projects L.L.C - VATIN: OM110077068": [
    "Eternal Horizon projects L.L.C",
    "Eternal horizon projects L.L.C - VATIN: OM110077068",
  ],
  "Finyan Cafe": ["Finyan", "Finyan cafe", "فنيان كافيه"],
  "Global Coffee L.L.C": ["GLOBAL COFFE L.L.C", "Global Coffee L.L.C"],
  "Halwa Coffee": ["Halwa cafe", "Halwa coffe", "Halwa coffee"],
  "Hawa Cafe": ["Hawa", "Hawa cafe"],
  "Hulm Cafe": ["Hulm cafe", "Hulum cafe"],
  "Just Fresh & Juice": ["Just fresh and juice", "Just fresh and juise"],
  "Just Fresh Burger": ["Just fresh burger", "Just fresh burgers"],
  "Kaio Cafe": ["Kaio", "Kaio cafe"],
  "Kaleem Cafe": ["Kaleem", "Kaleem cafe"],
  "Lathatha Cafe": ["Latha cafe", "Lathatha", "Lathatha cafe"],
  "Leaf & Co": ["Leaf&co", "Leaf & co"],
  "Lush Cafe": ["Lush", "Lush cafe", "Lush coffe"],
  "Makhtutat Cafe": ["Makhtutat cafe", "مخطوطات كافيه"],
  "Manzo Cafe": ["Manzo", "Manzo cafe"],
  "Meld Cafe": ["Meld", "Meld cafe"],
  "Orova Cafe": ["OROVA CAFE", "Orova cafe"],
  "Orto Cafe": ["Orto", "Orto cafe"],
  "Pluto Cafe": ["Pluto", "Pluto cafe", "Pluto coffe"],
  "Portal Cafe": ["Portal cafe", "Portal coffe"],
  "Sauna Cafe": ["Sauna", "Sauna cafe"],
  "Thara Cafe": ["Thara", "Thara cafe"],
  "Vivid Cafe": ["Vivid cafe"],
};

export function customerNameKey(name: string): string {
  return name.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

const aliases = new Map<string, string>();
for (const [canonical, variants] of Object.entries(customerGroups)) {
  for (const name of [canonical, ...variants]) aliases.set(customerNameKey(name), canonical);
}

export function canonicalCustomerName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, " ");
  return aliases.get(customerNameKey(trimmed)) ?? trimmed;
}
