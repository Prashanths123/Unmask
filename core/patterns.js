// The patterns Unmask looks for, named after India's Guidelines for Prevention
// and Regulation of Dark Patterns, 2023. It covers 7 of the 13 listed there.
export const PATTERNS = {
  false_urgency: {
    name: 'False urgency', colour: '#1a1a1d',
    what: 'Pressure to buy quickly, using timers, low-stock claims or what other people are doing.',
    advice: 'Take your time. Reload the page or come back later and see if the claim changes.',
  },
  basket_sneaking: {
    name: 'Basket sneaking', colour: '#1a1a1d',
    what: 'Something extra, such as insurance or a donation, is added without you choosing it.',
    advice: 'Untick it, then check the total again before you pay.',
  },
  confirm_shaming: {
    name: 'Confirm shaming', colour: '#1a1a1d',
    what: 'The "no" option is worded to make you feel guilty or foolish.',
    advice: 'Ignore the wording. Saying no is a normal choice.',
  },
  drip_pricing: {
    name: 'Drip pricing', colour: '#1a1a1d',
    what: 'Extra fees show up late, after you have seen a lower price.',
    advice: 'Compare the final total with the first price you saw, and with other sites.',
  },
  subscription_trap: {
    name: 'Subscription trap', colour: '#1a1a1d',
    what: 'It is easy to join but hard to leave, or a trial quietly turns into a paid plan.',
    advice: 'Set a reminder before the trial ends, and check how to cancel before joining.',
  },
  forced_action: {
    name: 'Forced action', colour: '#1a1a1d',
    what: 'You must agree to something unrelated, such as marketing messages, to continue.',
    advice: 'Look for a way to continue without agreeing, or opt out afterwards.',
  },
  interface_interference: {
    name: 'Interface interference', colour: '#1a1a1d',
    what: 'The design hides or plays down the choice the company does not want you to make.',
    advice: 'Look closely for small or pale text near the big button.',
  },
}

export const FROM_MODEL = {
  Urgency: 'false_urgency', Scarcity: 'false_urgency', 'Social Proof': 'false_urgency', Obstruction: 'subscription_trap',
}
