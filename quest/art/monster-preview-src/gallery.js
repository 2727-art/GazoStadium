const $ = selector=>document.querySelector(selector);
const {entries,colors,hall,river}=data;
const scene=$('.scene'),gallery=$('#grid'),picture=$('.picture'),portrait=$('#monster');
const article=$('article'),switcher=$('.switch'),dialog=$('dialog');
const styleButtons=[...switcher.querySelectorAll('button')];
const intents={attack:'攻撃',heavy:'強打',poison:'毒攻撃',venom:'猛毒攻撃',heal:'回復',magic:'魔法',wave:'大波'};
const gems=['#f7efcf','#5cd3ff','#ff6041','#b181ed','#ffc13d'];
// The original 80px sprites have different baselines. Artwork uses row 482/512.
const pixelFeet={gel:71,bat:67,rat:67,toadstool:69,spider:71,beetle:68,wolf:70,skeleton:68,
  golem:70,mage:67,wyvern:68,dragon:65,viper:73,fairy:68,leviathan:74,'bell-crab':76,'mirror-moth':68,'star-stag':76};
const number=i=>String(i+1).padStart(2,'0');
const illustrated=entries.filter(m=>m.art);
let selected=entries.findIndex(m=>m.kind==='dragon' && (m.art || !illustrated.length));
if(selected<0)selected=Math.max(0,entries.findIndex(m=>m.art));
let style=illustrated.length?'art':'pixel',color=0;
let active=-1,renderedStyle='';

$('#count').textContent='全'+entries.length+'種';
$('[data-style="art"]').disabled=!illustrated.length;
if(illustrated.length!==entries.length) {
  $('#notice').textContent=illustrated.length?'イラスト未収録の魔物はドット絵で表示しています。':'全種をドット絵で表示しています。';
}

const tiles=entries.map((monster,i)=>{
  const button=document.createElement('button');
  const image=new Image();
  const label=document.createElement('span');
  button.className='tile';
  button.dataset.number=number(i);
  image.alt='';
  image.draggable=false;
  label.textContent=monster.name;
  button.append(image,label);
  button.addEventListener('click',()=>{
    select(i);
    if(article.getBoundingClientRect().top<0)article.scrollIntoView({block:'center'});
  });
  gallery.append(button);
  return button;
});

const swatches=colors.map((label,i)=>{
  const button=document.createElement('button');
  const gem=document.createElement('i');
  gem.style.setProperty('--gem',gems[i]);
  button.append(gem,label);
  button.addEventListener('click',()=>{
    color=i;
    renderColor();
  });
  $('#colors').append(button);
  return button;
});

function showImage(image,m) {
  const type=style==='art' && m.art?'art':'pixel';
  image.parentNode.dataset.style=type;
  image.src=m[type];
}
function renderColor() {
  const m=entries[selected],form=m.forms[color];
  $('#name').dataset.long=form.name.length>7;
  $('#name').textContent=form.name;
  $('#location').textContent=form.location;
  portrait.dataset.variant=color;
  swatches.forEach((button,i)=>button.setAttribute('aria-pressed',i===color));
}

function select(i) {
  selected=(i+entries.length)%entries.length;
  const m=entries[selected];
  if(!m.forms[color])color=0;
  if(style!==renderedStyle){
    styleButtons.forEach(button=>button.setAttribute('aria-pressed',style===button.dataset.style));
    tiles.forEach((tile,n)=>showImage(tile.querySelector('img'),entries[n]));
    renderedStyle=style;
  }
  if(active!==selected) {
    active=selected;
    tiles.forEach((tile,n)=>tile.setAttribute('aria-pressed',n===selected));
    $('#number').textContent=number(selected);
    const water=m.kind==='leviathan';
    scene.dataset.water=water;
    scene.dataset.flying=['bat','mirror-moth','wyvern','fairy'].includes(m.kind);
    scene.style.setProperty('--pixel-bottom',(16-82*(1-pixelFeet[m.kind]/80))+'%');
    scene.style.setProperty('--backdrop','url("'+(water?river:hall)+'")');
    $('#moves').innerHTML=m.pattern.map(action=>intents[action]).join('<i aria-hidden="true">›</i>');
    $('#skill').textContent=m.skill;
    $('#colors').hidden=m.forms.length===1;
    $('#single').hidden=m.forms.length>1;
    $('#single').textContent=water?'川辺の海竜':'希少な魔物';
  }
  showImage(portrait,m);
  renderColor();
}

for(const button of styleButtons)button.addEventListener('click',()=>{
  style=button.dataset.style;
  select(selected);
});
$('#prev').addEventListener('click',()=>select(selected-1));
$('#next').addEventListener('click',()=>select(selected+1));

// Move the same live scene into the lightbox so colour and selection stay in sync.
picture.addEventListener('click',()=>{
  if(dialog.open)return dialog.close();
  $('.toolbar').prepend(switcher);
  dialog.append(article);
  picture.setAttribute('aria-label','拡大表示を閉じる');
  dialog.showModal();
  $('.close').focus();
});
$('.close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
dialog.addEventListener('close',()=>{
  $('header').append(switcher);
  $('#page').append(article);
  picture.setAttribute('aria-label','魔物を拡大');
  picture.focus({preventScroll:true});
});

document.addEventListener('keydown',event=>{
  if(event.ctrlKey || event.metaKey || event.altKey || event.isComposing)return;
  if(event.key==='ArrowLeft' || event.key==='ArrowRight') {
    event.preventDefault();
    select(selected+(event.key==='ArrowRight'?1:-1));
    if(gallery.contains(document.activeElement))tiles[selected].focus({preventScroll:true});
  } else if(event.code==='KeyV' && !event.repeat && illustrated.length) {
    style=style==='art'?'pixel':'art';
    select(selected);
  }
});
select(selected);
