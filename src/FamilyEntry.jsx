import React, { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { hideNativeSplash, initNative } from './native/init';
import { libraryPremium } from './native/premium';
import { audience, readShelf } from './family';

const modeKey = 'bwise.family.v1';
const shelfKey = 'bwise.family.books.v1';
const native = Capacitor.isNativePlatform();
const primary = 'rounded-2xl bg-teal-800 px-5 py-3 font-bold text-white';
const input = 'w-full rounded-xl border border-teal-700 bg-white px-4 py-3 text-lg';
const art = ['🌳','🌙','🐘','🚀','🦋','🐳'];

function Shelf({ reset }) {
  const [books,setBooks] = useState(() => {
    try { return readShelf(localStorage.getItem(shelfKey)); } catch { return null; }
  });
  const [title,setTitle] = useState('');
  const [error,setError] = useState('');
  function save(next) {
    try {
      localStorage.setItem(shelfKey,JSON.stringify(next));
      setBooks(next); setTitle(''); setError('');
    } catch { setError('Could not save. Check device storage.'); }
  }
  const done = books?.filter(b=>b.read).length;
  return <>
    <h1 className="text-3xl font-bold">My bookshelf</h1>
    <p>Books stay on this device. No sign-in needed.</p>
    {books ? <>
      <form className="flex gap-2" onSubmit={e=>{
        e.preventDefault();
        if(title.trim()) save([...books,{ title:title.trim(), read:false }]);
      }}>
        <input className={input+' min-w-0'} aria-label="Book title" placeholder="Book title" maxLength={160} value={title} onChange={e=>setTitle(e.target.value)} />
        <button className={primary} disabled={!title.trim()}>Add</button>
      </form>
      <div className="rounded-2xl bg-amber-100 p-4 text-lg font-bold" aria-live="polite">⭐ {done} of {books.length} finished</div>
      <p>Tap a book to mark it finished. Tap again to undo.</p>
      {books.map((book,i)=><button key={i} aria-pressed={book.read}
        className="flex w-full items-center gap-3 rounded-2xl bg-white p-4 text-left shadow-sm"
        onClick={()=>save(books.map((b,j)=>i===j ? {...b,read:!b.read} : b))}>
        <span className="text-3xl">{art[i%art.length]}</span>
        <span className="flex-1 break-all text-lg font-bold">{book.title}</span>
        <span className="text-2xl">{book.read?'⭐':'📖'}</span>
      </button>)}
    </> : <p role="alert">Cannot read this shelf. Saved data has been preserved.</p>}
    <p role="alert">{error}</p>
    {native && <button className="p-3 underline" onClick={reset}>Parent or guardian</button>}
  </>;
}

export default function FamilyEntry() {
  const [mode,setMode] = useState('loading');
  const [error,setError] = useState('');
  const [App,setApp] = useState(null);
  const [age,setAge] = useState('');
  async function family() {
    localStorage.setItem(modeKey,'family');
    if(native) await libraryPremium.pauseForFamilyShelf();
    setMode('family');
  }
  useEffect(()=>{
    document.getElementById('launch')?.remove();
    hideNativeSplash();
    (async()=>{
      if(localStorage.getItem(modeKey)==='family') await family();
      else setMode('entry');
    })().catch(()=>setError('Unable to open the local shelf. Please restart.'));
  },[]);
  async function submit(event) {
    event.preventDefault();
    const group=audience(age);
    if(!group) { setError('Enter your age in whole years.'); return; }
    setAge(''); setError(''); setMode('loading');
    try {
      if(group==='family') return await family();
      await initNative();
      const module=await import('./App');
      setApp(()=>module.default);
    } catch { setError('Unable to open Bwise Library. Please restart.'); }
  }
  async function reset() {
    try {
      await libraryPremium.verifyDeviceOwner();
      localStorage.removeItem(modeKey);
      setError(''); setMode('entry');
    } catch { setError('A parent or guardian must confirm the device screen lock.'); }
  }
  if(App) return <App/>;
  return <main className="min-h-screen overflow-auto bg-teal-50 text-teal-950" style={{height:'100dvh',paddingTop:'calc(var(--safe-top) + 24px)',paddingBottom:'calc(var(--safe-bottom) + 24px)'}}>
    <div className="mx-auto max-w-md space-y-5 px-6">
      <div className="flex items-center gap-3 text-xl font-bold"><img src="/icon-512.png" alt="" width="48" height="48" className="rounded-xl"/>Bwise Library</div>
      {mode==='entry' && <form onSubmit={submit} className="space-y-5 rounded-3xl bg-white p-6 shadow-sm">
        <label htmlFor="age" className="block text-xl font-bold">How old are you?<br/>आपकी उम्र क्या है?<br/>तुमचे वय किती आहे?</label>
        <input id="age" className={input} required inputMode="numeric" autoComplete="off" maxLength={3} value={age} onChange={e=>setAge(e.target.value)} />
        <p>Your age is checked on this device and is not saved. A parent can help.</p>
        <button className={primary+' w-full'}>Continue · आगे · पुढे</button>
      </form>}
      {mode==='family' && <Shelf reset={reset}/>}
      {mode==='loading' && !error && <p>Opening library…</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  </main>;
}
