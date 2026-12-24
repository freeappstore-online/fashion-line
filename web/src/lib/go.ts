/** Opens another screen of the app from anywhere in it. */
export const goTo = (href: string) => { history.pushState(null, '', href); window.dispatchEvent(new PopStateEvent('popstate')); window.scrollTo({ top: 0 }); };
