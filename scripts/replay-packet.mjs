// 1.4 reports saved the public excerpts and Rules citations, but omitted each page's
// original candidate list. Recover only families that the archived Rules brief cited.
export function replayPacket(account) {
  const rules = account.versions?.find(version => version.requested === 'Rules');
  const overview = rules?.sections?.[0]?.items;
  if (account.identity !== 'supported' || !overview?.length || !account.sources?.length)
    throw Error('The benchmark account has no supported identity and Rules packet.');
  const activity = overview.find(row => row.title === 'Business activity')?.text;
  const homepage = account.sources[0];
  const name = account.company;
  const identity = {name, activity, state: 'supported', submitted: account.url, resolved: homepage.url,
    approved: homepage.url, canonical: null, reason: 'Replayed the identity and sources from a public benchmark.',
    checkedAt: homepage.accessed, evidence: [{url: homepage.url, title: homepage.title, excerpt: activity}], candidates: []};
  const pages = account.sources.map(({id, title, url, accessed, excerpts, families}) => {
    if (new URL(url).origin !== new URL(homepage.url).origin)
      throw Error('Replay sources must belong to the recorded official site.');
    const cited = overview.filter(row => row.title !== 'Business activity' && row.status === 'verified' && row.sources.includes(id)).map(row => row.title);
    for (const channel of Object.values(rules.buyerEvidence || {}))
      for (const family of channel.familyEvidence || [])
        if (family.sources.includes(id)) cited.push(family.offering);
    return {id, title, url, accessed, excerpts, families: families ?? [...new Set(cited)]};
  });
  return {identity, packet: {pages, gaps: account.gaps ?? []}};
}
