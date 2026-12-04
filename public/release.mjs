export const BUILD='BT-v1';
export const FEEDBACK_VIEWS=new Set(['search','results','directory','map','studio','account','profile','foundation','following','site','beta','moderation','hyper']);
export const feedbackScope=(view,site)=>['bank','cybernews','archive'].includes(site)?'site':FEEDBACK_VIEWS.has(view)?view:'search';
