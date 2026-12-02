// The cram sheet's fixed part: the numbers, formulas and memory aids most often tested. Each
// fact also lives in a topic note (content.ts), so quizzes and the sheet never disagree.
export const NUMBERS: { group: string; items: [string, string][] }[] = [
  { group: 'Disclosures and trust funds', items: [
    ['TDS delivered late: buyer can cancel within', '3 days in person · 5 days by mail'],
    ['Trust funds deposited within', '3 business days'],
    ['Broker’s own money allowed in trust account', 'up to $200'],
    ['Lead-based paint rules', 'homes built before 1978 · 10 days to inspect'],
    ['Death on the property: disclose if within', '3 years'],
    ['Former military ordnance: disclose if within', '1 mile'],
  ] },
  { group: 'Property and taxes', items: [
    ['Prop 13', '1% of assessed value · up to 2% a year'],
    ['Property tax installments', 'Nov 1 (late after Dec 10) · Feb 1 (late after Apr 10)'],
    ['Lien date · homeowner’s exemption', 'Jan 1 · $7,000'],
    ['Prop 19 base transfers (55+, disabled, disaster)', 'up to 3 times'],
    ['Homestead exemption', '$300,000 to $600,000'],
    ['Adverse possession', '5 years + paying the taxes'],
    ['Prescriptive easement', '5 years (no taxes needed)'],
    ['Subdivided Lands Act (Public Report)', '5 or more lots'],
    ['Acre · section', '43,560 sq ft · 640 acres (1 sq mile)'],
  ] },
  { group: 'Contracts', items: [
    ['Liquidated damages, buyer-occupied 1-4 units', 'up to 3% of price (initialed)'],
    ['RPA contingencies (default)', '17 days investigation & appraisal · 21 days loan'],
    ['Leases that must be in writing', 'longer than 1 year'],
    ['Statute of limitations', '4 years written · 2 years oral'],
    ['Buyer representation agreement', '3 months maximum'],
  ] },
  { group: 'Financing', items: [
    ['One point', '1% of the loan'],
    ['Private mortgage insurance usually above', '80% LTV'],
    ['Loan Estimate · Closing Disclosure', '3 business days after application · 3 business days before closing'],
    ['Trustee’s sale timeline', '3 months after default notice · sale notice 20 days before'],
    ['Reinstatement allowed until', '5 business days before the sale'],
  ] },
  { group: 'Transfer and tax', items: [
    ['1031 exchange', 'identify in 45 days · close in 180'],
    ['Home sale exclusion', '$250,000 / $500,000 married · lived in 2 of 5 years'],
    ['Documentary transfer tax', '$1.10 per $1,000'],
    ['Withholding', 'California 3⅓% of price · FIRPTA 15%'],
  ] },
  { group: 'Landlord-tenant and licensing', items: [
    ['Security deposit (most landlords) · refund', '1 month’s rent · within 21 days'],
    ['Rent cap (AB 1482)', '5% + inflation, 10% maximum'],
    ['License term · continuing education', '4 years · 45 hours'],
    ['State exam', '150 questions · 3 hours · 70% to pass'],
  ] },
]

export const FORMULAS: [string, string][] = [
  ['Commission', 'price × rate, then the split'],
  ['Loan-to-value', 'loan ÷ the lower of price or appraisal'],
  ['Value (income approach)', 'net operating income ÷ cap rate'],
  ['Gross rent multiplier', 'price ÷ monthly rent'],
  ['Interest for a month', 'loan × annual rate ÷ 12'],
  ['Proration', 'yearly amount ÷ 360 × days (30-day months)'],
  ['Net to seller', 'price = (net + costs) ÷ (1 − commission rate)'],
  ['Profit %', '(sale − cost) ÷ cost'],
]

export const AIDS: [string, string][] = [
  ['OLD CAR', 'duties to the client: obedience, loyalty, disclosure, confidentiality, accounting, reasonable care'],
  ['MARIA', 'fixture tests: method, adaptability, relationship, intention, agreement'],
  ['PETE', 'government powers: police power, eminent domain, taxation, escheat'],
  ['TTIP', 'joint tenancy unities: time, title, interest, possession'],
  ['CBS', 'comparable better, subtract'],
  ['IRV', 'income = rate × value'],
  ['Disclose → elect → confirm', 'agency disclosure order'],
]
