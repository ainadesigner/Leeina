// The same public PostgREST predicate is applied before pagination on every v1.2 route.
(function (root) {
  'use strict';
  const aliases = new Map([
    ['festhome-metamorph-ai-film-award-2027','filmfreeway-metamorph-ai-film-award-2027']
  ]);
  function canonical(id) { return aliases.get(id) || id }
  function filters(now = Date.now()) {
    const today = new Date(now + 9*3600000).toISOString().slice(0,10);
    // A precise timestamp wins over the calendar date. With no timestamp, require a published date.
    const deadline = 'or(deadline_at.gt.now,and(deadline_at.is.null,deadline.gte.'+today+'))';
    const competitions = 'or(opportunity_type.in.(contest,challenge,hackathon),and(opportunity_type.eq.open_call,primary_ai_category.in.("AI 영상","AI 영화","AI 이미지")))';
    const conditions = [deadline,competitions,...Array.from(aliases.keys(),id=>'id.neq.'+id)];
    return {status:'eq.live',verification_status:'eq.verified',official_source_verified:'is.true',
      ai_policy:'neq.prohibited', application_url:'not.is.null', and:'('+conditions.join(',')+')'};
  }
  const api = Object.freeze({filters, canonical});
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.AICHAvailability=api;
})(typeof window!=='undefined'?window:null);
