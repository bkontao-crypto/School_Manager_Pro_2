// Thème « Centre de pilotage » : la palette `blue` est remappée sur les couleurs du nouveau design,
// ce qui harmonise d'un coup toutes les pages existantes (boutons, liens, menu) sans toucher à leur code.
module.exports={content:['./index.html','./src/**/*.{ts,tsx}'],theme:{extend:{
  colors:{blue:{50:'#f1f3ff',100:'#e4e9ff',200:'#c9d3ff',600:'#536dfe',700:'#4a5fe8',800:'#1d2a50',900:'#111a35'}},
  fontFamily:{sans:['Inter','ui-sans-serif','system-ui','-apple-system','Segoe UI','sans-serif']},
  boxShadow:{card:'0 8px 30px rgba(24,38,76,.055)'}}},plugins:[]};
