import { categoryLabel, catalogCategories, canonicalCategory } from '../../genres';
import React, { useState } from 'react';
import { useTranslation } from '../../i18n/useTranslation';
import { libraryApi } from '../../native/libraryApi';

export default function AdminConfigModal({ type, config, records = [], onClose, onSuccess }) {
  const { t, language } = useTranslation();
  const [editing,setEditing]=useState('');
  const [notice,setNotice]=useState('');
  const l=(en,mr,hi)=>language==='mr'?mr:language==='hi'?hi:en;
  const [val, setVal] = useState('');
  const [saving, setSaving] = useState(false);
  const configKey = ({ Category: 'categories', Location: 'locations', Current_Status: 'currentStatuses', Current_Statuses: 'currentStatuses', Initial_Status: 'initialStatuses' })[type] || 'categories';
  const existingItems = (config && config[configKey]) || [];
  const typeLabel = ({ Category: t('legacy.Category'), Location: t('legacy.Location'), Current_Status: t('legacy.Status'), Current_Statuses: t('legacy.Status'), Initial_Status: t('legacy.Initial Status') })[type] || type.replace('_', ' ');
  const handleDelete = (item) => {
    const used = configKey === 'categories' ? records.filter(record => String(record.category || '').trim().toLowerCase() === item.trim().toLowerCase()).length : 0;
    const warning = used ? l('This genre is used by '+used+' records. Removing the option will retain their existing genre. Continue?', 'हा प्रकार '+used+' नोंदींमध्ये वापरला आहे. त्यांचा विद्यमान प्रकार कायम राहील. पुढे जायचे?', 'यह विधा '+used+' रिकॉर्ड में है। उनकी मौजूदा विधा बनी रहेगी। जारी रखें?') : t('legacy.Remove {{item}} from {{type}} options?', { item, type: typeLabel });
    if (!window.confirm(warning)) return;
    setSaving(true);
    libraryApi.deleteAdminConfigItem(type, item)
      .then(onSuccess)
      .catch((error) => {
        setSaving(false);
        alert(t('values.Could not save: {{error}}', { error: error.message }));
      });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!val.trim()) return;
    setSaving(true);
    libraryApi.addAdminConfigItem(type, val.trim())
      .then(onSuccess)
      .catch((error) => {
        setSaving(false);
        alert(t('values.Could not save: {{error}}', { error: error.message }));
      });
  };

  if(configKey==='categories'){
    const fold=v=>String(v||'').normalize('NFKC').trim().toLowerCase();
    const custom=existingItems.filter(v=>!catalogCategories.includes(canonicalCategory(v))&&!catalogCategories.some(k=>[k,categoryLabel(k,'mr'),categoryLabel(k,'hi')].some(n=>fold(n)===fold(v))));
    const submit=async e=>{
      e.preventDefault();const next=val.trim();if(!next)return;
      if([...catalogCategories.flatMap(k=>[k,categoryLabel(k,'mr'),categoryLabel(k,'hi')]),...custom.filter(v=>v!==editing)].some(v=>fold(v)===fold(next))){setNotice(l('Genre already exists','हा प्रकार आधीच आहे','यह विधा पहले से मौजूद है'));return;}
      setSaving(true);
      try{const result=await(editing?libraryApi.renameGenre(editing,next):libraryApi.addAdminConfigItem(type,next));onSuccess(result);}
      catch(error){setNotice(error.message);setSaving(false);}
    };
    return <section role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex flex-col bg-[#F3F7F6]">
      <header className="flex items-center gap-3 bg-[#183531] px-4 pb-4 pt-[calc(1rem+var(--safe-top))] text-white"><button type="button" onClick={onClose} aria-label={l('Back','मागे','वापस')} className="h-10 w-10 text-xl">←</button><h2 className="font-black">{l('Manage & Add Genre','प्रकार व्यवस्थापित करा आणि जोडा','विधा प्रबंधित करें और जोड़ें')}</h2></header>
      <div className="flex-1 overflow-y-auto p-4 pb-[calc(1rem+var(--safe-bottom))]">
        <form onSubmit={submit} className="mb-5 space-y-3 rounded-2xl bg-white p-4"><h3 className="font-bold text-forest">{editing?l('Edit genre','प्रकार बदला','विधा बदलें'):l('Add custom genre','नवीन प्रकार जोडा','नई विधा जोड़ें')}</h3><div className="flex gap-2"><input required value={val} onChange={e=>{setVal(e.target.value);setNotice('');}} className="min-w-0 flex-1 rounded-xl border p-3" aria-label={l('Genre name','प्रकाराचे नाव','विधा का नाम')}/><button disabled={saving} className="rounded-xl bg-[#1E7E72] px-4 font-bold text-white">{editing?t('meta.save'):t('legacy.Add')}</button></div>{editing&&<button type="button" onClick={()=>{setEditing('');setVal('');}}>{t('legacy.Cancel')}</button>}{notice&&<p role="status" className="text-sm text-rose-700">{notice}</p>}</form>
        <h3 className="mb-2 font-bold text-forest">{l('Custom genres','वैयक्तिक प्रकार','कस्टम विधाएँ')} ({custom.length})</h3>
        <div className="mb-5 divide-y rounded-xl bg-white">{custom.map(item=><div key={item} className="flex items-center gap-2 p-3"><span className="min-w-0 flex-1 break-words">{item}</span><button type="button" disabled={saving} aria-label={l('Edit','बदला','बदलें')} onClick={()=>{setEditing(item);setVal(item);setNotice('');}} className="h-10 w-10 text-teal-700"><i className="fa-solid fa-pen"/></button><button type="button" disabled={saving} aria-label={l('Delete','हटवा','हटाएं')} onClick={()=>handleDelete(item)} className="h-10 w-10 text-rose-700"><i className="fa-solid fa-trash"/></button></div>)}</div>
        <h3 className="mb-2 font-bold text-forest">{l('Default genres','मूळ प्रकार','डिफ़ॉल्ट विधाएँ')} ({catalogCategories.length})</h3><div className="divide-y rounded-xl bg-white">{[...catalogCategories].sort((a,b)=>categoryLabel(a,language).localeCompare(categoryLabel(b,language),language)).map(item=><div key={item} className="flex items-center justify-between gap-3 p-3"><span>{categoryLabel(item,language)}</span><i className="fa-solid fa-lock text-xs text-slate-400"/></div>)}</div>
      </div></section>;
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-3">
      <div className="bg-white w-full max-w-sm rounded-2xl p-4 shadow-2xl border border-sand/40">
        <div className="modal-teal-header -mx-4 -mt-4 mb-3 rounded-t-2xl">
          <h2 className="text-xs font-black uppercase">{t('legacy.Manage & Add {{type}}', { type: typeLabel })}</h2>
          <button type="button" onClick={onClose} aria-label={t('legacy.Close')}><i className="fa-solid fa-xmark"></i></button>
        </div>
        <div className="mb-3 max-h-36 overflow-y-auto space-y-1">
          <p className="text-[9px] font-black uppercase tracking-wide text-stone-500">{t('legacy.Existing options')}</p>
          {existingItems.length ? existingItems.map(item => <div key={item} className="flex items-center justify-between rounded bg-alabaster px-2 py-1.5"><span className="text-xs text-charcoal">{configKey === 'categories' ? categoryLabel(item) : item}</span><button type="button" onClick={() => handleDelete(item)} className="text-rose-600 px-2" aria-label={`Remove ${item}`}><i className="fa-solid fa-trash"></i></button></div>) : <p className="text-[10px] text-stone-400">{t('legacy.No options added yet.')}</p>}
        </div>
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div><label className="text-[9px] font-black uppercase text-stone-500">{t('legacy.Add new value *')}</label><input type="text" required value={val} onChange={e => setVal(e.target.value)} className="w-full bg-alabaster border rounded p-2 focus:outline-none" /></div>
          <button type="submit" disabled={saving} className="w-auto min-w-[64px] px-4 py-2 bg-forest text-alabaster font-black rounded text-xs uppercase tracking-wider active:scale-95">
            {saving ? t('legacy.Saving...') : t('legacy.Add')}
          </button>
        </form>
      </div>
    </div>
  );
}
