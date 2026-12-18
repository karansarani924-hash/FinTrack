import next from 'eslint-config-next/core-web-vitals'
export default [...next,{rules:{'react-hooks/set-state-in-effect':'off','react-hooks/exhaustive-deps':'off','@next/next/no-img-element':'off'}}]