// Names, notes, prices and variant ids come from ameerahperfume.com (31 Dec 2026).
// v / price / was are [50 ml, 100 ml]. Update them here when the Shopify store changes.
export const STORE = 'https://ameerahperfume.com';
export const CURRENCY = '$';
export const SIZES = ['50 ml', '100 ml'];
export const TRIO_PRICE = 129;  // "Buy 3 Perfumes at $129". Assumed to mean the 100 ml size.

// Logo redrawn as a path from the site header. Swap in the original vector if you have it.
export const LOGO = 'M0 155 31 0H45L70 155H54L33 14 5 155ZM10 118H48V122H10ZM150 0H166L195 128 224 0H238V155H224V22L197 155H191L155 16V155H150ZM328 0H379V4H343V74H370V78H343V151H379V155H328ZM458 0H508V4H473V74H500V78H473V151H508V155H458ZM585 0H618C638 0 645 14 645 40 645 64 638 78 624 81L651 155H634L608 82H600V155H585ZM600 4V78H612C626 78 630 66 630 40 630 14 626 4 612 4ZM722 155 753 0H767L792 155H776L755 14 727 155ZM732 118H770V122H732ZM869 0H884V76H918V0H932V155H918V80H884V155H869Z';

export const SCENTS = [
  { id: 'layali', name: 'Layali Al Ameerah', type: 'Oriental gourmand', raw: 'Rose', shape: 'tower',
    handle: 'layali-al-ameerah-oriental-gourmand-perfume', v: [49818576683201, 49818576715969], price: [33.75, 52.5], was: [45, 70],
    bg: '#f4b5bf', card: '#a92145', liquid: '#ff3d66', juice: 'ff3d66', ink: '#7d1230',
    line: 'The magic of the night: rose and oud, sweetened with praline.',
    notes: [['Rose', 'Oud'], ['Praline', 'Vanilla'], ['Patchouli']] },
  { id: 'aloudh', name: 'Ameerah Al Oudh', type: 'Woody floral', raw: 'Oud', shape: 'tower',
    handle: 'ameerah-al-oudh-woody-floral-fragrance', v: [49819785461953, 49819785494721], price: [36, 56], was: [45, 70],
    bg: '#e7c198', card: '#85451b', liquid: '#ff8a2a', juice: 'ff8a2a', ink: '#5c2a0c',
    line: 'Rich, woody oud, balanced by rose and warmed with amber.',
    notes: [['Oud'], ['Rose'], ['Amber', 'Vanilla', 'Musk']] },
  { id: 'zafran', name: 'Amber de Zafran', type: 'Warm spicy amber', raw: 'Saffron', shape: 'flask',
    handle: 'amber-de-zafran-warm-spicy-amber-fragrance', v: [49819790475457, 49819790508225], price: [36, 56], was: [45, 70],
    bg: '#ffd071', card: '#c96d08', liquid: '#ffae1c', juice: 'ffae1c', ink: '#873604',
    line: 'Golden saffron spice running into deep, resonant amber.',
    notes: [['Saffron', 'Amber'], ['Cedarwood'], ['Musk']] },
  { id: 'cristal', name: 'Cristal Rosé', type: 'Fruity floral', raw: 'Magnolia', shape: 'square',
    handle: 'cristal-rose-fruity-floral-eau-de-parfum', v: [49818580287681, 49818580320449], price: [30, 44.93], was: [40, 59.99],
    bg: '#fcd5de', card: '#c9446e', liquid: '#ff86a6', juice: 'ff86a6', ink: '#9b2450',
    line: 'Juicy pomegranate over a delicate heart of peony and magnolia.',
    notes: [['Pomegranate'], ['Peony', 'Magnolia'], ['Musk', 'Amber']] },
  { id: 'azure', name: 'Azure Ameerah', type: 'Fresh aquatic', raw: 'Bergamot', shape: 'flask',
    handle: 'azure-ameerah-fresh-aquatic-perfume', v: [49818589429953, 49818589462721], price: [30, 44.93], was: [40, 59.99],
    bg: '#b7deee', card: '#1f7598', liquid: '#4cc4ff', juice: '4cc4ff', ink: '#0d4560',
    line: 'Sparkling bergamot and sea air, for day or night.',
    notes: [['Bergamot'], ['Sea notes'], ['Amber', 'Musk']] },
];
