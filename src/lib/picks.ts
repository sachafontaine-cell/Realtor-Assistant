// Hand-picked skim, chapter by chapter: what the DRE salesperson exam asks (checked against
// DRE's exam outline, RE 425). Each entry is a sentence's fingerprint (reflow.ts), never the
// book's text. Chapters not listed here use the automatic skim rules.
const P = (ids: string) => new Set(ids.trim().split(/\s+/))

export const SKIM_PICKS: Record<string, Set<string>> = {
  // Real estate licensing and endorsement: who needs a license, how to get and keep it, discipline.
  'principles.1': P(`
    1yyqhap zol89 p22wr0 1czzfnh
    16qy2w6 9k4wun psgavc 1c2l9ou 1t2hmyw 1stbtod pfwgpr 17arzl7 ypb4v7 n8tpu3 jy5e0s fc04xt
    k26g6f cj7ris pik8d4 1ms7eos 1imj5gj 3d5rad 75b863 albzl2 1jbbjbz
    4sin0a ex5j9t 1b958hv e18tgu 18j47al 1svaqbh 17qfjc7
    6snfo4 1iwtb38.2 9qvsyp el2s5 6pzx7u.2 1vwm5lh rzijr7.2 1ufckto.2 1lxkb3x.2 qmqy8x.2 5uhfl7.2 yrfeb7.2 em62xe.2 lrtsnk b468yo.2 17k2k6v ag68o0 1qdtcx0
    yx546v ikbhdu k9ld77 148t5fm 1ksi9c8 1y27y4 1digj3k 188rjf8 1jc5dje hcfgf3 104kw8p 16fpo2 1mr3jlq
    tq86ue 14d0wio 8gvay6 1xe9tjl 16f7h7v 1az9c1u 1sbkpuu tcfc2f 1sufxqu 1yy0i4q 15vwffz 1nm82ys vz3r5l 12kxetv
    qgnz6 23k78y 1iw60t1
    10ne5li 13djvsc 1omkav 1jlxidg 1yer5ow 1n1hyzj 1y315kq ynz209 mqjf8g 1ly72kv 1egd7mw
    y1jqal fn8966 fb3eus t4m0iq 1ww8g4x 1kgs2ip 7jeno9 1xkkpch 1tg49tk
    69ubvc a5nnkq 19k5qz0 16k0zp0 1a0yo4g 1nc32x8
    hrgcrm 1kxjru jtmlki e166b4 ewet33 1tn7e9b nhd8zn ztuo9n
    ppwj2y 1uvuubx e0lc6q nynjiz cu1l10 1wxti1c d7puhz
    1t7gtts mvqajl 1qliy0v 22vus2 1ywe4yc fz93fd 146e34r wtbssp 8dxpqn 1d1butm 1ar4ph2 1esrg4t u0y8os
  `),
  // Agency: who the parties are, how agency is created, what the broker owes the client.
  'principles.2': P(`
    y63ymo 12cex9n 1vt9brv s81t6 xg6412 c13npx r2e3d7 1obh0vs 1qrg4yf 16whq8g hx84km kdxq8h 1dqzoey 7w9cbz
    1u6hq3f kk1vvr 14qcnl5 89fryo fsldln xi0g6e 1wl634j a1pyxj
    1td8k91 rd8lov mb5oqh 95id7c 9hg04u
  `),
  // The agency law disclosure: what it is, which transactions, who gets it and when, confirmation.
  'principles.3': P(`
    1t3jx1d 50k2w1 y5oim8 wxskgv x58p60 14o96hg 179t9a9 1ksr7e0 1us923k gks3e2 jgs17n 40vxul 50eq2i
    qh2pqw 15ppe4z ph181u 112mguv l506z0 1era3b8 1c36sxt oqxqf3 z0rvp9
    e7q58y 12mpr60 1ro8q8v 1cbe22k
    11u77rz 7bcxqm nvapm7 1kdssmh 1814ixs lvrfzy 1iuc049 14mnk8c
    ntekbn 1q77iyz 1bmsf58 14p1wep 3s3v99 2fjusi 1ujpvlv 19udpnf rcm62i 3eltm1
    1wx3231 rzijr7 1vqdrk4 1yemsc5
    1194n1u 1xp38ru 18q5to9 10yo1qx 1j9dmp6
  `),
}

/** The exam topics each hand-checked chapter covers (they drive the chapter quiz). Other chapters use the topics' own chapter. */
export const CHAPTER_TOPICS: Record<string, string[]> = {
  'principles.1': ['practice.license', 'agency.supervision'],
  'principles.2': ['agency.creation', 'agency.duties'],
  'principles.3': ['agency.disclosure', 'agency.duties'],
}
