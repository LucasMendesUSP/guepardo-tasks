import React, { useState, useEffect, useRef } from 'react';
import { doc, setDoc, onSnapshot } from "firebase/firestore";
import { db } from './firebase'; // Importação do arquivo de configuração criado no Passo 3

// --- CONSTANTES & DADOS INICIAIS ---
const PROJECT_COLORS = [
  '#FBBF24', '#F97316', '#4B5563', '#000000', '#eb4034', '#53ba3a', 
  '#3aba9a', '#3a71ba', '#a93aba', '#d46e2a', '#d42a2a', '#db586e'
];

const INITIAL_PROJECTS = [];

const INITIAL_TASKS = [];

const INITIAL_GANTT = [];

const INITIAL_EVENTS = [];

export default function App() {
  const [activeTab, setActiveTab] = useState('home');

  // Inicialização vazia (os dados reais são carregados do Firebase sem sobrescrever a nuvem)
  const [projects, setProjects] = useState(INITIAL_PROJECTS);
  const [tasks, setTasks] = useState(INITIAL_TASKS);
  const [ganttSteps, setGanttSteps] = useState(INITIAL_GANTT);
  const [dependencies, setDependencies] = useState([]);
  const [events, setEvents] = useState(INITIAL_EVENTS);
  const [milestones, setMilestones] = useState([]);
  const [shoppingList, setShoppingList] = useState([]);

  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id || null);
  const [currentDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  });
  const [viewMonth, setViewMonth] = useState(() => new Date().getMonth());
  const [viewYear, setViewYear] = useState(() => new Date().getFullYear());

  const [taskDrawer, setTaskDrawer] = useState({ isOpen: false, taskId: null });
  const [ganttDrawer, setGanttDrawer] = useState({ isOpen: false, stepId: null });
  const [eventDrawer, setEventDrawer] = useState({ isOpen: false, event: null });
  const [projectDrawer, setProjectDrawer] = useState({ isOpen: false, projectId: null });
  const [editingGanttTitleId, setEditingGanttTitleId] = useState(null);

  const [draftSubtask, setDraftSubtask] = useState('');
  const [draftLinkName, setDraftLinkName] = useState('');
  const [draftLinkUrl, setDraftLinkUrl] = useState('');

  // Estados da Lista de Compras
  const [draftItemName, setDraftItemName] = useState('');
  const [draftItemQty, setDraftItemQty] = useState('1');
  const [draftItemCategory, setDraftItemCategory] = useState('');
  const [draftItemPrice, setDraftItemPrice] = useState('');
  const [draftItemUrl, setDraftItemUrl] = useState('');

  // --- FIREBASE: SINCRONIZAÇÃO EM TEMPO REAL ---
  const docRef = doc(db, "guepardo_data", "main_state");
  const isNetworkUpdate = useRef(false); // Flag para evitar loop infinito
  const hasLoadedFromCloud = useRef(false); // Trava que impede sobrescrever o Firebase antes de ler os dados salvos
  const [cloudSyncTick, setCloudSyncTick] = useState(0); // Sincroniza o ciclo de renderização sem setTimeout

  // Listener para carregar dados da nuvem
  useEffect(() => {
    const unsubscribe = onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        isNetworkUpdate.current = true; // Avisa o app que os dados vieram da nuvem
        const data = docSnap.data();
        
        if (data.projects) {
          setProjects(data.projects);
          setSelectedProjectId(prev =>
            prev && data.projects.some(p => p.id === prev) ? prev : (data.projects[0]?.id || null)
          );
        }
        if (data.tasks) setTasks(data.tasks);
        if (data.ganttSteps) setGanttSteps(data.ganttSteps);
        if (data.dependencies) setDependencies(data.dependencies);
        if (data.events) setEvents(data.events);
        if (data.milestones) setMilestones(data.milestones);
        if (data.shoppingList) setShoppingList(data.shoppingList);

        hasLoadedFromCloud.current = true;
        // Reseta a flag rapidamente após a atualização dos estados
        setTimeout(() => { isNetworkUpdate.current = false; }, 100);
      } else {
        // Se a base de dados estiver vazia (1º uso), cria o documento inicial vazio
        setDoc(docRef, {
          projects: [],
          tasks: [],
          ganttSteps: [],
          dependencies: [],
          events: [],
          milestones: [],
          shoppingList: []
        });
        hasLoadedFromCloud.current = true;
      }
    });

    return () => unsubscribe();
  }, []);

  // Função para gravar dados
  const saveDataToCloud = (newPayload) => {
    setDoc(docRef, newPayload, { merge: true }).catch((error) => {
      console.error("Erro ao salvar no Firebase:", error);
    });
  };

  // Listener para salvar alterações sempre que um estado for modificado localmente
  useEffect(() => {
    if (!hasLoadedFromCloud.current) return; // Bloqueia escrita antes da leitura inicial do Firebase
    if (isNetworkUpdate.current) return; // Ignora se a mudança veio do Firebase (evita loop)
    
    saveDataToCloud({ projects, tasks, ganttSteps, dependencies, events, milestones, shoppingList });
  }, [projects, tasks, ganttSteps, dependencies, events, milestones, shoppingList]);


  // --- BACKUP MANUAL (Opcional, mas útil caso queira fazer o download do Firebase) ---
  const handleExportBackup = () => {
    const payload = { projects, tasks, ganttSteps, dependencies, events, milestones, shoppingList };
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(payload, null, 2));
    const anchor = document.createElement('a');
    anchor.setAttribute('href', dataStr);
    anchor.setAttribute('download', `guepardo_task_backup_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const handleImportBackup = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target.result);
        if (data.projects) setProjects(data.projects);
        if (data.tasks) setTasks(data.tasks);
        if (data.ganttSteps) setGanttSteps(data.ganttSteps);
        if (data.dependencies) setDependencies(data.dependencies);
        if (data.events) setEvents(data.events);
        if (data.milestones) setMilestones(data.milestones);
        if (data.shoppingList) setShoppingList(data.shoppingList);
        alert('Backup carregado com sucesso!');
      } catch (err) {
        alert('Falha ao importar: Arquivo JSON inválido.');
      }
    };
    reader.readAsText(file);
  };

  const getCurrentFormattedDate = () => {
    const now = new Date();
    return `${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()} ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
  };

  const getShortDate = () => {
    const now = new Date();
    return `${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getFullYear()}`;
  };

  // --- KANBAN LOGIC ---
  const handleDragStart = (e, taskId) => e.dataTransfer.setData('taskId', taskId.toString());
  const handleDrop = (e, column) => {
    e.preventDefault();
    const taskId = parseInt(e.dataTransfer.getData('taskId'));
    setTasks(tasks.map(t => t.id === taskId ? { ...t, column, lastMovedAt: getCurrentFormattedDate() } : t));
  };
  const addTask = (column) => setTasks([...tasks, { id: Date.now(), projectId: selectedProjectId, title: 'Nova Tarefa', column, priority: 'media', subgroup: '', description: '', createdAt: getShortDate(), lastMovedAt: null, links: [], subtasks: [] }]);
  const updateTask = (id, updates) => setTasks(tasks.map(t => t.id === id ? { ...t, ...updates, updatedAt: getCurrentFormattedDate() } : t));

  const handleAddSubtask = (taskId) => {
    if (!draftSubtask.trim()) return;
    const task = tasks.find(t => t.id === taskId);
    updateTask(taskId, { subtasks: [...(task.subtasks||[]), { title: draftSubtask, completed: false }] });
    setDraftSubtask('');
  };

  const handleAddLink = (taskId) => {
    if (!draftLinkUrl.trim()) return;
    const task = tasks.find(t => t.id === taskId);
    updateTask(taskId, { links: [...(task.links||[]), { name: draftLinkName || 'Link', url: draftLinkUrl }] });
    setDraftLinkName('');
    setDraftLinkUrl('');
  };

  const addProject = () => {
    // Nova lógica de criação padrão de projeto (sem prompt)
    const newId = Date.now();
    setProjects([...projects, { id: newId, name: 'Projeto', color: '#FBBF24' }]);
    setSelectedProjectId(newId);
  };

  // --- GANTT LOGIC ---
  const ganttRef = useRef(null);

  const propagateDependencies = (steps, stepId, deltaDays) => {
    let updatedSteps = [...steps];
    dependencies.filter(d => d.from === stepId).forEach(dep => {
      const parent = updatedSteps.find(s => s.id === dep.from);
      const child = updatedSteps.find(s => s.id === dep.to);
      if (parent && child && parent.end >= child.start) {
        const shift = (parent.end - child.start) + 1;
        updatedSteps[updatedSteps.findIndex(s => s.id === child.id)] = { ...child, start: child.start + shift, end: child.end + shift };
        updatedSteps = propagateDependencies(updatedSteps, child.id, shift);
      }
    });
    return updatedSteps;
  };

  const handleGanttAction = (e, actionType, stepId) => {
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const stepIndex = ganttSteps.findIndex(s => s.id === stepId);
    const step = ganttSteps[stepIndex];
    if (!step) return;

    const initialStart = step.start;
    const initialEnd = step.end;
    const initialRow = step.row;

    const handleMouseMove = (moveEvent) => {
      const deltaDays = Math.round((moveEvent.clientX - startX) / 40);
      const deltaRows = Math.round((moveEvent.clientY - startY) / 60);
      let newSteps = [...ganttSteps];

      if (actionType === 'move') {
        const newStart = Math.max(1, initialStart + deltaDays);
        const newRow = Math.max(0, initialRow + deltaRows);
        const duration = initialEnd - initialStart;
        newSteps[stepIndex] = { ...step, start: newStart, end: newStart + duration, row: newRow };
        setGanttSteps(propagateDependencies(newSteps, stepId, newStart - initialStart));
      } else if (actionType === 'resizeLeft') {
        const newStart = Math.min(initialEnd, Math.max(1, initialStart + deltaDays));
        newSteps[stepIndex] = { ...step, start: newStart };
        setGanttSteps(propagateDependencies(newSteps, stepId, newStart - initialStart));
      } else if (actionType === 'resizeRight') {
        const newEnd = Math.max(initialStart, initialEnd + deltaDays);
        newSteps[stepIndex] = { ...step, end: newEnd };
        setGanttSteps(propagateDependencies(newSteps, stepId, 0));
      }
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleMilestoneDrag = (e, milestoneId) => {
    e.stopPropagation();
    const startX = e.clientX;
    const milestone = milestones.find(m => m.id === milestoneId);
    if (!milestone) return;
    
    const initialDay = milestone.day;

    const handleMouseMove = (moveEvent) => {
      const deltaDays = Math.round((moveEvent.clientX - startX) / 40);
      const newDay = Math.max(1, initialDay + deltaDays);
      setMilestones(prev => prev.map(m => m.id === milestoneId ? { ...m, day: newDay } : m));
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const deleteDependency = (depId) => setDependencies(dependencies.filter(d => d.id !== depId));
  const updateGanttStep = (id, updates) => setGanttSteps(ganttSteps.map(s => s.id === id ? { ...s, ...updates, updatedAt: getCurrentFormattedDate() } : s));

  // --- SHOPPING LIST LOGIC ---
  const handleAddShoppingItem = (e) => {
    e.preventDefault();
    if (!draftItemName.trim()) return;
    const newItem = {
      id: Date.now(),
      name: draftItemName.trim(),
      quantity: draftItemQty.trim() || '1',
      category: draftItemCategory.trim(),
      price: draftItemPrice ? parseFloat(draftItemPrice) : null,
      url: draftItemUrl.trim(),
      purchased: false,
      createdAt: getShortDate()
    };
    setShoppingList([newItem, ...shoppingList]);
    setDraftItemName('');
    setDraftItemQty('1');
    setDraftItemCategory('');
    setDraftItemPrice('');
    setDraftItemUrl('');
  };

  const toggleShoppingItem = (id) => {
    setShoppingList(shoppingList.map(item =>
      item.id === id ? { ...item, purchased: !item.purchased, updatedAt: getCurrentFormattedDate() } : item
    ));
  };

  const deleteShoppingItem = (id) => {
    setShoppingList(shoppingList.filter(item => item.id !== id));
  };

  const clearPurchasedShoppingItems = () => {
    setShoppingList(shoppingList.filter(item => !item.purchased));
  };

  // --- RENDERIZADORES ---
  const renderSidebar = () => (
    <div className="w-full h-16 md:w-64 md:h-full bg-[#1A1C23] text-white flex flex-row md:flex-col shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.3)] md:shadow-2xl relative z-50 shrink-0">
      <div className="p-3 md:p-6 flex flex-col items-center justify-center border-r md:border-r-0 md:border-b border-gray-800 w-20 md:w-full shrink-0">
        <img src="guepardo_logo.png" alt="Símbolo Guepardo" className="w-8 h-8 md:w-16 md:h-16 object-contain md:mb-3" />
        <img src="guepardo_text.png" alt="Guepardo Motoracing" className="hidden md:block w-full h-8 object-contain" />
      </div>
      
      <nav className="flex-1 flex flex-row md:flex-col justify-center items-center md:items-stretch p-2 md:p-4 gap-2 md:gap-2 md:space-y-2">
        <button onClick={() => setActiveTab('home')} className={`p-3 rounded-lg flex items-center justify-center md:justify-start gap-3 transition-colors ${activeTab === 'home' ? 'bg-[#FF6B00] font-bold text-white' : 'hover:bg-gray-800 text-gray-300'}`}>
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
          <span className="hidden md:block">Início</span>
        </button>
        <button onClick={() => setActiveTab('kanban')} className={`p-3 rounded-lg flex items-center justify-center md:justify-start gap-3 transition-colors ${activeTab === 'kanban' ? 'bg-[#FF6B00] font-bold text-white' : 'hover:bg-gray-800 text-gray-300'}`}>
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="2"/><path strokeLinecap="round" strokeWidth="2" d="M9 4v16M15 4v16"/></svg>
          <span className="hidden md:block">Kanban</span>
        </button>
        <button onClick={() => setActiveTab('gantt')} className={`p-3 rounded-lg flex items-center justify-center md:justify-start gap-3 transition-colors ${activeTab === 'gantt' ? 'bg-[#FF6B00] font-bold text-white' : 'hover:bg-gray-800 text-gray-300'}`}>
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h6M4 12h10M4 18h6 M12 6h8 M16 18h4"></path></svg>
          <span className="hidden md:block">Gantt</span>
        </button>
        <button onClick={() => setActiveTab('calendar')} className={`p-3 rounded-lg flex items-center justify-center md:justify-start gap-3 transition-colors ${activeTab === 'calendar' ? 'bg-[#FF6B00] font-bold text-white' : 'hover:bg-gray-800 text-gray-300'}`}>
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line strokeLinecap="round" strokeWidth="2" x1="16" y1="2" x2="16" y2="6"></line><line strokeLinecap="round" strokeWidth="2" x1="8" y1="2" x2="8" y2="6"></line><line strokeLinecap="round" strokeWidth="2" x1="3" y1="10" x2="21" y2="10"></line></svg>
          <span className="hidden md:block">Calendário</span>
        </button>
        <button onClick={() => setActiveTab('shopping')} className={`p-3 rounded-lg flex items-center justify-center md:justify-start gap-3 transition-colors ${activeTab === 'shopping' ? 'bg-[#FF6B00] font-bold text-white' : 'hover:bg-gray-800 text-gray-300'}`}>
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
          <span className="hidden md:block">Compras</span>
        </button>
      </nav>

      {/* Backup e Logo da USP no final */}
      <div className="hidden md:flex flex-col gap-3 p-4 pt-6 border-t border-gray-800 mt-auto">
        <div className="flex flex-col gap-2 text-xs">
          <button onClick={handleExportBackup} className="w-full bg-[#2A2D3A] hover:bg-gray-700 text-gray-200 py-2.5 px-3 rounded font-bold transition-colors">
            Exportar Backup
          </button>
          <label className="w-full bg-[#2A2D3A] hover:bg-gray-700 text-gray-200 py-2.5 px-3 rounded font-bold text-center cursor-pointer transition-colors">
            Importar Backup
            <input type="file" accept=".json" onChange={handleImportBackup} className="hidden" />
          </label>
        </div>
        <img src="eesc_usp_logo.png" alt="EESC USP" className="w-full h-auto mt-2 object-contain filter invert brightness-0 opacity-80 hover:opacity-100 transition-opacity" />
      </div>
    </div>
  );

  const renderKanban = () => {
    const columns = ['fazer', 'fazendo', 'bloqueado', 'feito'];
    const projectTasks = tasks.filter(t => t.projectId === selectedProjectId);
    const activeProject = projects.find(p => p.id === selectedProjectId);

    return (
      <div className="flex-1 flex flex-col h-full bg-gray-50 overflow-hidden relative">
        <div className="pt-4 px-4 bg-white border-b shadow-sm z-10 flex gap-2 overflow-x-auto items-end h-16">
          {projects.map(p => (
            <div 
              key={p.id} 
              onClick={() => setSelectedProjectId(p.id)} 
              className={`group relative p-3 pb-2 rounded-t-lg cursor-pointer min-w-[150px] font-bold text-white transition-all flex justify-between items-center ${p.id === selectedProjectId ? 'border-b-0 z-20 shadow-md ring-2 ring-offset-2 ring-gray-400' : 'opacity-70 hover:opacity-100'}`}
              style={{ backgroundColor: p.color }}
            >
              <span className="flex-1 text-sm truncate">{p.name}</span>
              <button onClick={(e) => { e.stopPropagation(); setProjectDrawer({ isOpen: true, projectId: p.id }); }} className="opacity-0 group-hover:opacity-100 text-white bg-black/20 hover:bg-black/40 rounded px-2 py-0.5 ml-2 text-xs transition-opacity">✎</button>
            </div>
          ))}
          <button onClick={addProject} className="p-2.5 pb-2 mb-0.5 rounded-t-lg cursor-pointer font-bold bg-gray-200 text-gray-600 hover:bg-gray-300 transition-colors flex items-center justify-center w-10 text-sm">
            +
          </button>
        </div>

        <div className="flex-1 flex overflow-x-auto p-4 md:p-8 gap-6 items-start">
          {columns.map(col => (
            <div key={col} className="bg-[#E5E7EB] rounded-lg p-4 w-72 md:w-[340px] shrink-0 flex flex-col shadow-sm border border-gray-200" onDragOver={(e) => e.preventDefault()} onDrop={(e) => handleDrop(e, col)}>
              <h3 className="font-bold text-gray-700 mb-4 uppercase text-xs tracking-wider">{col}</h3>
              <div className="flex-1 flex flex-col gap-3 min-h-[100px]">
                {projectTasks.filter(t => t.column === col).map(task => (
                  <div key={task.id} draggable onDragStart={(e) => handleDragStart(e, task.id)} onClick={() => setTaskDrawer({ isOpen: true, taskId: task.id })} className="bg-white p-4 rounded shadow-sm border border-gray-100 cursor-grab hover:shadow-md transition-shadow group relative flex flex-col justify-between">
                    <div className="flex justify-between items-start gap-2 mb-2">
                      <span 
                        onClick={(e) => {
                          e.stopPropagation();
                          const prioridades = ['baixa', 'media', 'alta', 'urgente'];
                          const indexAtual = prioridades.indexOf(task.priority || 'media');
                          const proximaPrioridade = prioridades[(indexAtual + 1) % prioridades.length];
                          updateTask(task.id, { priority: proximaPrioridade });
                        }}
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase cursor-pointer hover:brightness-95 transition-all ${task.priority === 'urgente' ? 'bg-red-100 text-red-700' : task.priority === 'alta' ? 'bg-orange-100 text-orange-700' : task.priority === 'media' ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700'}`}
                      >
                        {task.priority}
                      </span>
                    </div>
                    <div className="font-bold text-gray-900 text-sm leading-snug mb-3">
                      {task.title}
                    </div>
                    <div className="pt-2 border-t border-gray-100 flex justify-between items-end">
                      <span className="text-xs font-semibold text-gray-400 truncate max-w-[120px]">{task.subgroup}</span>
                      <div className="text-[10px] text-gray-400 text-right font-medium leading-tight">
                        <div>Criado: {task.createdAt}</div>
                        {task.lastMovedAt && <div>Movido: {task.lastMovedAt}</div>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <button onClick={() => addTask(col)} className="mt-4 p-2 text-gray-500 hover:bg-gray-300 rounded font-bold transition-colors text-sm">+ Nova Tarefa</button>
            </div>
          ))}
        </div>

        {/* GAVETA DE EDIÇÃO DO PROJETO */}
        {projectDrawer.isOpen && (
          <div className="absolute top-0 right-0 w-full md:w-80 h-full bg-white shadow-2xl md:border-l p-6 z-50">
             {(() => {
               const proj = projects.find(p => p.id === projectDrawer.projectId);
               if (!proj) return null;
               return (
                 <div className="flex flex-col h-full space-y-5">
                    <div className="flex justify-between items-center pb-4 border-b">
                      <h2 className="text-lg font-bold text-[#2A3143]">Editar Projeto</h2>
                      <button onClick={() => setProjectDrawer({ isOpen: false, projectId: null })} className="text-gray-400 hover:text-gray-800 text-xl font-light">✕</button>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Nome do Projeto</label>
                      <input className="w-full p-2.5 border border-gray-200 rounded text-sm text-gray-800 focus:outline-none" value={proj.name} onChange={e => setProjects(projects.map(p => p.id === proj.id ? { ...p, name: e.target.value } : p))} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-gray-500 mb-2 uppercase">Cor do Projeto</label>
                      <div className="flex flex-wrap gap-2">
                        {PROJECT_COLORS.map(c => (
                          <button key={c} onClick={() => setProjects(projects.map(p => p.id === proj.id ? { ...p, color: c } : p))} className={`w-7 h-7 rounded-full shadow-sm border-2 ${proj.color === c ? 'border-gray-900 scale-125' : 'border-transparent hover:scale-110'} transition-transform`} style={{ backgroundColor: c }} />
                        ))}
                      </div>
                    </div>
                    <div className="mt-auto pt-4 border-t">
                      <button onClick={() => { if(confirm('Tem certeza que deseja excluir o projeto e as tarefas associadas?')){ setProjects(projects.filter(p => p.id !== proj.id)); setTasks(tasks.filter(t => t.projectId !== proj.id)); setProjectDrawer({ isOpen: false, projectId: null }); setSelectedProjectId(projects[0]?.id || null); } }} className="text-xs text-red-500 font-bold hover:underline">
                        Excluir Projeto
                      </button>
                    </div>
                 </div>
               )
             })()}
          </div>
        )}

        {/* GAVETA LATERAL KANBAN */}
        {taskDrawer.isOpen && (
          <div className="absolute top-0 right-0 w-full md:w-[420px] h-full bg-white shadow-2xl md:border-l p-6 z-50 overflow-y-auto">
            {(() => {
              const task = tasks.find(t => t.id === taskDrawer.taskId);
              if (!task) return null;
              return (
                <div className="flex flex-col h-full space-y-5">
                  <div className="flex justify-between items-center pb-4 border-b">
                    <h2 className="text-lg font-bold text-[#2A3143]">Detalhes da Tarefa</h2>
                    <button onClick={() => setTaskDrawer({ isOpen: false, taskId: null })} className="text-gray-400 hover:text-gray-800 text-xl font-light">✕</button>
                  </div>
                  
                  <div>
                    <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Título</label>
                    <input className="w-full p-2.5 border border-gray-200 rounded text-gray-800 text-sm focus:outline-none focus:border-gray-400" value={task.title} onChange={e => updateTask(task.id, { title: e.target.value })} />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Prioridade</label>
                      <select className="w-full p-2.5 border border-gray-200 rounded text-gray-800 text-sm focus:outline-none bg-white appearance-none" value={task.priority} onChange={e => updateTask(task.id, { priority: e.target.value })}>
                        <option value="baixa">Baixa</option>
                        <option value="media">Média</option>
                        <option value="alta">Alta</option>
                        <option value="urgente">Urgente</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Subgrupo</label>
                      <input className="w-full p-2.5 border border-gray-200 rounded text-gray-800 text-sm focus:outline-none" value={task.subgroup || ''} onChange={e => updateTask(task.id, { subgroup: e.target.value })} />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Descrição & Links</label>
                    <textarea className="w-full p-2.5 border border-gray-200 rounded text-gray-800 text-sm focus:outline-none min-h-[120px] resize-y" placeholder="Detalhes..." value={task.description || ''} onChange={e => updateTask(task.id, { description: e.target.value })} />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Etapas / Sub-tarefas</label>
                    <div className="space-y-2 mb-2">
                      {task.subtasks?.map((sub, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <input type="checkbox" checked={sub.completed} className="w-4 h-4 accent-gray-600 cursor-pointer" onChange={(e) => { const newSubtasks = [...task.subtasks]; newSubtasks[i] = { ...sub, completed: e.target.checked, completedAt: e.target.checked ? getShortDate() : null }; updateTask(task.id, { subtasks: newSubtasks }); }} />
                          <input className={`flex-1 min-w-0 bg-transparent border-b border-transparent focus:border-gray-300 outline-none text-sm ${sub.completed ? 'line-through text-gray-400' : 'text-gray-700'}`} value={sub.title} onChange={(e) => { const newSubtasks = [...task.subtasks]; newSubtasks[i].title = e.target.value; updateTask(task.id, { subtasks: newSubtasks }); }} />
                          <button onClick={() => updateTask(task.id, { subtasks: task.subtasks.filter((_, idx) => idx !== i) })} className="text-gray-300 hover:text-red-500 font-bold px-1">✕</button>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input className="flex-1 p-2 border border-gray-200 rounded text-sm focus:outline-none" placeholder="Nova etapa..." value={draftSubtask} onChange={e => setDraftSubtask(e.target.value)} onKeyDown={e => { if(e.key === 'Enter') handleAddSubtask(task.id) }} />
                      <button onClick={() => handleAddSubtask(task.id)} className="bg-[#E5E7EB] hover:bg-gray-300 px-3 rounded font-bold text-gray-600">+</button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Links Anexados</label>
                    <div className="space-y-2 mb-2">
                      {task.links?.map((link, i) => (
                        <div key={i} className="flex items-center gap-2 text-sm">
                          <a href={link.url} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline flex-1 truncate font-medium">{link.name}</a>
                          <button onClick={() => updateTask(task.id, { links: task.links.filter((_, idx) => idx !== i) })} className="text-gray-300 hover:text-red-500 font-bold px-1">✕</button>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input className="w-1/3 p-2 border border-gray-200 rounded text-sm focus:outline-none" placeholder="Nome (Ex: Docs)" value={draftLinkName} onChange={e => setDraftLinkName(e.target.value)} />
                      <input className="flex-1 p-2 border border-gray-200 rounded text-sm focus:outline-none" placeholder="https://..." value={draftLinkUrl} onChange={e => setDraftLinkUrl(e.target.value)} onKeyDown={e => { if(e.key === 'Enter') handleAddLink(task.id) }} />
                      <button onClick={() => handleAddLink(task.id)} className="bg-[#E5E7EB] hover:bg-gray-300 px-3 rounded font-bold text-gray-600">+</button>
                    </div>
                  </div>

                  <div className="mt-auto pt-4 border-t">
                    <button onClick={() => { setTasks(tasks.filter(t => t.id !== task.id)); setTaskDrawer({ isOpen: false, taskId: null }); }} className="text-xs text-red-500 font-bold hover:underline">
                      Excluir Tarefa
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>
    );
  };

  const renderGantt = () => {
    const days = Array.from({ length: 120 }, (_, i) => i + 1);
    
    const drawConnections = () => dependencies.map(dep => {
      const fromStep = ganttSteps.find(s => s.id === dep.from);
      const toStep = ganttSteps.find(s => s.id === dep.to);
      if (!fromStep || !toStep) return null;
      const startX = fromStep.end * 40;
      const startY = (fromStep.row * 60) + 70;
      const endX = (toStep.start - 1) * 40;
      const endY = (toStep.row * 60) + 70;
      const pathData = `M ${startX} ${startY} C ${startX + 15} ${startY}, ${endX - 15} ${endY}, ${endX} ${endY}`;
      return (
        <g key={dep.id}>
          <path d={pathData} fill="none" stroke="transparent" strokeWidth="15" className="cursor-pointer" onClick={() => deleteDependency(dep.id)} />
          <path d={pathData} fill="none" stroke="#9ca3af" strokeWidth="2" className="pointer-events-none hover:stroke-red-500 transition-colors" />
        </g>
      );
    });

    return (
      <div className="flex-1 flex flex-col bg-white overflow-hidden relative">
        <div className="flex justify-between items-center p-4 md:px-8 border-b bg-gray-50 z-30">
           <h2 className="text-xl md:text-2xl font-bold text-[#1A202C]">Cronograma / Gantt</h2>
           <div className="flex gap-2">
             <button 
                onClick={() => { 
                  const maxEnd = ganttSteps.length > 0 ? Math.max(...ganttSteps.map(s => s.end)) : 1;
                  setMilestones([...milestones, {id: Date.now(), title: 'Novo Milestone', day: maxEnd, color: '#FBBF24'}]); 
                }} 
                className="bg-[#FBBF24] hover:bg-[#F59E0B] text-black px-3 md:px-4 py-2 font-bold text-sm rounded shadow-sm flex items-center gap-1 transition-colors"
             >
               <span className="text-lg leading-none">⚑</span> Novo Milestone
             </button>
             <button onClick={() => setGanttSteps([...ganttSteps, {id: Date.now(), title: 'Nova Etapa', start: 1, end: 5, color: '#374151', row: ganttSteps.length}])} className="bg-[#374151] hover:bg-gray-900 text-white px-3 md:px-4 py-2 font-bold text-sm rounded shadow-sm transition-colors">
               + Nova Etapa
             </button>
           </div>
        </div>

        <div className="flex-1 overflow-auto relative select-none" ref={ganttRef}>
          <div className="w-[4800px] relative h-full min-h-[800px]">
            <div className="flex border-b sticky top-0 bg-white z-20 shadow-sm">
              {days.map(d => <div key={d} className="w-[40px] flex-shrink-0 text-center text-[10px] text-gray-500 py-2 border-r bg-[#F9FAFB]">{d}</div>)}
            </div>
            
            <div className="absolute top-10 left-0 w-full h-[calc(100%-40px)] flex pointer-events-none opacity-20">
              {days.map(d => <div key={d} className="w-[40px] flex-shrink-0 border-r border-gray-300"></div>)}
            </div>
            
            {/* MILESTONES */}
            {milestones.map(m => (
              <div key={m.id} className="absolute top-0 h-full w-0.5 z-20" style={{ left: `${(m.day - 1) * 40 + 20}px`, backgroundColor: m.color || '#FBBF24' }}>
                <div 
                  className="absolute top-[42px] left-1/2 -translate-x-1/2 text-[10px] font-bold px-1.5 py-0.5 rounded shadow cursor-grab active:cursor-grabbing hover:scale-110 transition-transform select-none" 
                  style={{ backgroundColor: m.color || '#FBBF24', color: m.color === '#ef4444' ? 'white' : 'black' }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setMilestones(milestones.map(mile => mile.id === m.id ? { ...mile, color: mile.color === '#FBBF24' ? '#ef4444' : '#FBBF24' } : mile));
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setMilestones(milestones.filter(mile => mile.id !== m.id));
                  }}
                  onMouseDown={(e) => handleMilestoneDrag(e, m.id)}
                >
                  ⚑
                </div>
              </div>
            ))}

            <svg className="absolute top-0 left-0 w-full h-full pointer-events-auto z-10">{drawConnections()}</svg>
            
            {ganttSteps.map(step => (
              <div 
                key={step.id} className="absolute h-10 rounded shadow-md flex items-center text-white font-bold text-sm group z-20 hover:brightness-110 transition-[filter]"
                style={{ left: `${(step.start - 1) * 40}px`, width: `${(step.end - step.start + 1) * 40}px`, top: `${step.row * 60 + 50}px`, backgroundColor: step.color }}
              >
                {/* Esticador Esquerdo */}
                <div className="absolute left-0 top-0 w-3 h-full cursor-w-resize bg-black/0 hover:bg-black/10 rounded-l" onMouseDown={(e) => handleGanttAction(e, 'resizeLeft', step.id)} />

                {/* Arrastar e Editar (Meio) */}
                <div className="flex-1 w-full h-full flex items-center px-4 cursor-grab active:cursor-grabbing overflow-hidden" onMouseDown={(e) => handleGanttAction(e, 'move', step.id)}>
                   {editingGanttTitleId === step.id ? (
                      <input
                        autoFocus
                        className="bg-black/20 border-none text-white outline-none w-full font-bold px-1 rounded shadow-inner"
                        defaultValue={step.title}
                        onBlur={(e) => { updateGanttStep(step.id, { title: e.target.value }); setEditingGanttTitleId(null); }}
                        onKeyDown={(e) => { if(e.key === 'Enter') e.target.blur(); }}
                        onMouseDown={e => e.stopPropagation()}
                      />
                   ) : (
                      <span className="truncate w-full select-none" onDoubleClick={(e) => { e.stopPropagation(); setEditingGanttTitleId(step.id); }}>
                        {step.title}
                      </span>
                   )}
                </div>

                {/* Botão de Configuração Oculto (Aparece ao Hover) */}
                <button onClick={() => setGanttDrawer({ isOpen: true, stepId: step.id })} className="absolute right-4 opacity-0 group-hover:opacity-100 text-white bg-black/20 hover:bg-black/40 rounded px-1.5 py-0.5 text-[10px] transition-opacity z-10" onMouseDown={e => e.stopPropagation()}>⚙️</button>

                {/* Esticador Direito */}
                <div className="absolute right-0 top-0 w-3 h-full cursor-e-resize bg-black/0 hover:bg-black/10 rounded-r" onMouseDown={(e) => handleGanttAction(e, 'resizeRight', step.id)} />
              </div>
            ))}
          </div>
        </div>

        {/* GAVETA DE CONFIGURAÇÃO DE ETAPAS GANTT */}
        {ganttDrawer.isOpen && (
          <div className="absolute top-0 right-0 w-full md:w-80 h-full bg-white shadow-2xl md:border-l p-6 z-50">
             {(() => {
               const step = ganttSteps.find(s => s.id === ganttDrawer.stepId);
               if (!step) return null;
               return (
                 <div className="flex flex-col h-full space-y-4">
                    <div className="flex justify-between items-center pb-4 border-b">
                      <h2 className="text-lg font-bold text-gray-800">Configurar Etapa</h2>
                      <button onClick={() => setGanttDrawer({ isOpen: false, stepId: null })} className="text-gray-400 hover:text-gray-800 text-xl font-light">✕</button>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Título</label>
                      <input className="w-full p-2 border border-gray-200 rounded text-sm text-gray-800 focus:outline-none focus:border-gray-400" value={step.title} onChange={e => updateGanttStep(step.id, { title: e.target.value })} />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Início (Dia)</label>
                        <input type="number" className="w-full p-2 border border-gray-200 rounded text-sm text-gray-800 focus:outline-none" value={step.start} onChange={e => updateGanttStep(step.id, { start: parseInt(e.target.value) || 1 })} />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Fim (Dia)</label>
                        <input type="number" className="w-full p-2 border border-gray-200 rounded text-sm text-gray-800 focus:outline-none" value={step.end} onChange={e => updateGanttStep(step.id, { end: parseInt(e.target.value) || 1 })} />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Linha Horizontal (Row)</label>
                      <input type="number" className="w-full p-2 border border-gray-200 rounded text-sm text-gray-800 focus:outline-none" value={step.row} onChange={e => updateGanttStep(step.id, { row: parseInt(e.target.value) || 0 })} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-gray-500 mb-2 uppercase">Cor</label>
                      <div className="flex flex-wrap gap-2">
                        {PROJECT_COLORS.map(c => (
                          <button key={c} onClick={() => updateGanttStep(step.id, { color: c })} className={`w-6 h-6 rounded-full shadow-sm border-2 ${step.color === c ? 'border-gray-900 scale-125' : 'border-transparent hover:scale-110'} transition-transform`} style={{ backgroundColor: c }} />
                        ))}
                      </div>
                    </div>
                    <div className="mt-auto pt-4 border-t">
                      <button onClick={() => { setGanttSteps(ganttSteps.filter(s => s.id !== step.id)); setGanttDrawer({ isOpen: false, stepId: null }); }} className="text-xs text-red-500 font-bold hover:underline">
                        Excluir Etapa
                      </button>
                    </div>
                 </div>
               );
             })()}
          </div>
        )}
      </div>
    );
  };

  const renderCalendar = () => {
    const daysCount = new Date(viewYear, viewMonth + 1, 0).getDate();
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const emptyDays = Array.from({ length: firstDayOfWeek }, (_, i) => i);
    const daysInMonth = Array.from({ length: daysCount }, (_, i) => i + 1);
    const monthName = new Date(viewYear, viewMonth).toLocaleString('pt-BR', { month: 'long' });
    const formattedMonthYear = `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} ${viewYear}`;
    const sortedEvents = [...events].sort((a, b) => new Date(a.date + 'T00:00:00') - new Date(b.date + 'T00:00:00'));

    return (
      <div className="flex-1 flex flex-col md:flex-row bg-gray-50 overflow-hidden relative">
        <div className="flex-1 p-4 md:p-8 overflow-y-auto">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
            <h1 className="text-2xl md:text-3xl font-bold text-gray-900">{formattedMonthYear}</h1>
            <button onClick={() => setEventDrawer({ isOpen: true, event: { id: Date.now(), title: 'Novo Evento', date: `${viewYear}-${(viewMonth + 1).toString().padStart(2, '0')}-10`, type: 'Evento Normal', description: '', color: '#3a71ba' }})} className="w-full md:w-auto bg-[#1A1C23] text-white px-4 py-3 md:py-2 rounded font-bold hover:bg-gray-800">
              + Adicionar Evento
            </button>
          </div>

          <div className="flex justify-center items-center gap-3 mb-6">
            <button
              onClick={() => {
                if (viewMonth === 0) {
                  setViewMonth(11);
                  setViewYear(viewYear - 1);
                } else {
                  setViewMonth(viewMonth - 1);
                }
              }}
              className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded font-bold transition-colors"
            >
              &lt;
            </button>
            <button
              onClick={() => {
                if (viewMonth === 11) {
                  setViewMonth(0);
                  setViewYear(viewYear + 1);
                } else {
                  setViewMonth(viewMonth + 1);
                }
              }}
              className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded font-bold transition-colors"
            >
              &gt;
            </button>
          </div>
          
          <div className="grid grid-cols-7 gap-2 md:gap-4">
            {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(d => (
              <div key={d} className="text-center font-bold text-gray-400 uppercase text-[10px] md:text-xs tracking-widest">{d}</div>
            ))}
            {emptyDays.map(empty => (
              <div key={`empty-${empty}`} className="min-h-[80px] md:min-h-[120px] bg-gray-100/50 rounded border border-transparent" />
            ))}
            {daysInMonth.map(day => {
              const dateStr = `${viewYear}-${(viewMonth + 1).toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
              const dayEvents = events.filter(e => e.date === dateStr);
              const targetDate = new Date(viewYear, viewMonth, day);
              const isToday = targetDate.getTime() === currentDate.getTime();
              
              return (
                <div key={day} className={`min-h-[80px] md:min-h-[120px] bg-white border p-1 md:p-2 rounded flex flex-col shadow-sm transition-all hover:shadow-md ${isToday ? 'border-[#FF6B00] ring-1 ring-[#FF6B00]' : 'border-gray-200'}`}>
                  <div 
                    onClick={() => setEventDrawer({ isOpen: true, event: { id: Date.now(), title: 'Novo Evento', date: dateStr, type: 'Evento Normal', description: '', color: '#3a71ba' }})}
                    className="cursor-pointer text-right text-xs md:text-sm font-bold mb-1 md:mb-2 p-1 rounded hover:bg-gray-50"
                    style={dayEvents.length > 0 ? { color: dayEvents[0].color } : { color: isToday ? '#FF6B00' : '#9ca3af' }}
                  >
                    {monthName.substring(0, 3).toUpperCase()} {day}
                  </div>
                  <div className="flex-1 flex flex-col gap-1 overflow-y-auto">
                    {dayEvents.map(e => (
                      <div key={e.id} onClick={() => setEventDrawer({ isOpen: true, event: { ...e }})} className="text-[10px] md:text-xs px-1 md:px-2 py-0.5 md:py-1 rounded font-bold text-white cursor-pointer truncate shadow-sm hover:opacity-80" style={{ backgroundColor: e.color }}>
                        {e.title}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="w-full md:w-80 bg-white border-t md:border-t-0 md:border-l shadow-xl flex flex-col h-1/3 md:h-full shrink-0">
          <div className="p-4 md:p-6 border-b">
            <h2 className="text-lg md:text-xl font-bold text-[#1A202C]">Próximos Eventos</h2>
          </div>
          <div className="flex-1 p-4 md:p-6 space-y-4 overflow-y-auto">
            {sortedEvents.map(e => {
              const eventDateObj = new Date(e.date + 'T00:00:00');
              const diffDays = Math.ceil((eventDateObj - currentDate) / (1000 * 60 * 60 * 24));
              let statusText = diffDays < 0 ? 'Passou' : diffDays === 0 ? 'Hoje' : diffDays === 1 ? 'Amanhã' : `Faltam ${diffDays} dias`;
              const eventMonthShort = eventDateObj.toLocaleString('pt-BR', { month: 'short' }).replace('.', '');
              return (
                <div key={e.id} className="p-3 rounded-lg border border-gray-100 flex items-center gap-3 md:gap-4 hover:shadow-md hover:border-gray-200 transition-all cursor-pointer" onClick={() => setEventDrawer({ isOpen: true, event: { ...e }})}>
                  <div className="flex flex-col items-center justify-center w-12 h-12 md:w-14 md:h-14 rounded-md bg-gray-50 border-l-4 shadow-sm" style={{ borderLeftColor: e.color }}>
                    <span className="text-[10px] font-bold text-gray-500 uppercase leading-none">{eventMonthShort}</span>
                    <span className="text-base md:text-lg font-black leading-none" style={{ color: e.color }}>{e.date.split('-')[2]}</span>
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm md:text-sm text-gray-800 leading-tight truncate">{e.title}</h3>
                    <div className="flex gap-2 text-[10px] md:text-xs mt-1">
                      <span className={`font-bold ${diffDays < 0 ? 'text-gray-400' : 'text-[#FF6B00]'}`}>{statusText}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* GAVETA LATERAL DO EVENTO */}
        {eventDrawer.isOpen && (
          <div className="absolute top-0 right-0 w-full md:w-[380px] h-full bg-white shadow-2xl md:border-l p-6 z-50">
             <div className="flex flex-col h-full space-y-5">
                <div className="flex justify-between items-center pb-4 border-b">
                  <h2 className="text-lg font-bold text-[#2A3143]">Detalhes do Evento</h2>
                  <button onClick={() => setEventDrawer({ isOpen: false, event: null })} className="text-gray-400 hover:text-gray-800 text-xl font-light">✕</button>
                </div>
                
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Título do Evento</label>
                  <input className="w-full p-2.5 border border-gray-200 rounded text-sm text-gray-800 focus:outline-none focus:border-gray-400" value={eventDrawer.event.title} onChange={e => setEventDrawer({ ...eventDrawer, event: { ...eventDrawer.event, title: e.target.value }})} />
                </div>
                
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Data</label>
                  <input type="date" className="w-full p-2.5 border border-gray-200 rounded text-sm text-gray-800 focus:outline-none" value={eventDrawer.event.date} onChange={e => setEventDrawer({ ...eventDrawer, event: { ...eventDrawer.event, date: e.target.value }})} />
                </div>
                
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-2 uppercase">Cor do Evento</label>
                  <div className="flex flex-wrap gap-2">
                    {PROJECT_COLORS.map(c => (
                      <button key={c} onClick={() => setEventDrawer({ ...eventDrawer, event: { ...eventDrawer.event, color: c }})} className={`w-7 h-7 rounded-full shadow-sm border-2 ${eventDrawer.event.color === c ? 'border-gray-900 scale-125' : 'border-transparent hover:scale-110'} transition-transform`} style={{ backgroundColor: c }} />
                    ))}
                  </div>
                </div>

                <div>
                   <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Tipo</label>
                   <select className="w-full p-2.5 border border-gray-200 rounded text-sm text-gray-800 bg-white focus:outline-none" value={eventDrawer.event.type || 'Evento Normal'} onChange={e => setEventDrawer({...eventDrawer, event: {...eventDrawer.event, type: e.target.value}})}>
                     <option value="Evento Normal">Evento Normal</option>
                     <option value="Feriado">Feriado</option>
                     <option value="Marco">Marco / Reunião</option>
                   </select>
                </div>

                <div>
                   <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Descrição</label>
                   <textarea className="w-full p-2.5 border border-gray-200 rounded text-sm text-gray-800 focus:outline-none min-h-[120px] resize-y" placeholder="Alinhamento com capitão..." value={eventDrawer.event.description || ''} onChange={e => setEventDrawer({...eventDrawer, event: {...eventDrawer.event, description: e.target.value}})} />
                </div>

                <div className="mt-auto pt-4 border-t flex gap-2">
                  <button onClick={() => { const savedEvent = { ...eventDrawer.event, updatedAt: getCurrentFormattedDate() }; setEvents(events.find(e => e.id === savedEvent.id) ? events.map(e => e.id === savedEvent.id ? savedEvent : e) : [...events, savedEvent]); setEventDrawer({ isOpen: false, event: null }); }} className="flex-1 p-3 bg-gray-900 hover:bg-gray-800 text-white font-bold text-sm rounded shadow-sm transition-colors">
                    Salvar
                  </button>
                  {events.find(e => e.id === eventDrawer.event.id) && (
                    <button onClick={() => { setEvents(events.filter(e => e.id !== eventDrawer.event.id)); setEventDrawer({ isOpen: false, event: null }); }} className="flex-1 p-3 bg-red-50 hover:bg-red-100 text-red-600 font-bold text-sm rounded transition-colors">
                      Excluir
                    </button>
                  )}
                </div>
             </div>
          </div>
        )}
      </div>
    );
  };

  const renderShoppingList = () => {
    const pendingItems = shoppingList.filter(item => !item.purchased);
    const purchasedItems = shoppingList.filter(item => item.purchased);
    const totalPendingCost = pendingItems.reduce((acc, item) => {
      const qtyNum = parseFloat(item.quantity) || 1;
      return acc + (item.price ? item.price * qtyNum : 0);
    }, 0);

    return (
      <div className="flex-1 flex flex-col h-full bg-gray-50 overflow-hidden">
        {/* Cabeçalho */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 md:px-8 border-b bg-white shadow-sm gap-2 shrink-0">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-[#1A202C]">Lista de Compras</h1>
            <p className="text-xs text-gray-500 mt-0.5">
              {pendingItems.length} {pendingItems.length === 1 ? 'item pendente' : 'itens pendentes'} • {purchasedItems.length} {purchasedItems.length === 1 ? 'comprado' : 'comprados'}
            </p>
          </div>
          {totalPendingCost > 0 && (
            <div className="bg-orange-50 border border-orange-200 px-3 py-1.5 rounded-lg text-right">
              <span className="block text-[10px] font-bold uppercase text-orange-600 tracking-wider">Estimativa Pendente</span>
              <span className="text-sm md:text-base font-black text-gray-900">
                {totalPendingCost.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
              </span>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6">
          {/* Formulário de Adição Rápida */}
          <form onSubmit={handleAddShoppingItem} className="bg-white p-4 rounded-lg shadow-sm border border-gray-200">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4">
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Item *</label>
                <input
                  type="text"
                  placeholder="Ex: Parafuso M8, Filamento PLA..."
                  className="w-full p-2.5 border border-gray-200 rounded text-sm text-gray-800 focus:outline-none focus:border-[#FF6B00]"
                  value={draftItemName}
                  onChange={e => setDraftItemName(e.target.value)}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Qtd.</label>
                <input
                  type="text"
                  placeholder="1"
                  className="w-full p-2.5 border border-gray-200 rounded text-sm text-gray-800 focus:outline-none focus:border-[#FF6B00]"
                  value={draftItemQty}
                  onChange={e => setDraftItemQty(e.target.value)}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Categoria</label>
                <input
                  type="text"
                  placeholder="Ex: Chassi, Eletrônica"
                  className="w-full p-2.5 border border-gray-200 rounded text-sm text-gray-800 focus:outline-none focus:border-[#FF6B00]"
                  value={draftItemCategory}
                  onChange={e => setDraftItemCategory(e.target.value)}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Valor Unit. (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0,00"
                  className="w-full p-2.5 border border-gray-200 rounded text-sm text-gray-800 focus:outline-none focus:border-[#FF6B00]"
                  value={draftItemPrice}
                  onChange={e => setDraftItemPrice(e.target.value)}
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="w-full bg-[#FF6B00] hover:bg-[#e56000] text-white font-bold text-sm p-2.5 rounded shadow-sm transition-colors"
                >
                  + Adicionar
                </button>
              </div>
            </div>
            <div className="mt-3">
              <input
                type="url"
                placeholder="Link de referência / fornecedor (opcional)..."
                className="w-full p-2 border border-gray-100 bg-gray-50 rounded text-xs text-gray-700 focus:outline-none focus:bg-white focus:border-gray-300"
                value={draftItemUrl}
                onChange={e => setDraftItemUrl(e.target.value)}
              />
            </div>
          </form>

          {/* Lista de Itens Pendentes */}
          <div className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500">
              A Comprar ({pendingItems.length})
            </h2>
            {pendingItems.length === 0 ? (
              <div className="bg-white border border-dashed border-gray-300 rounded-lg p-8 text-center text-sm text-gray-400">
                Nenhum item pendente na lista de compras.
              </div>
            ) : (
              <div className="space-y-2">
                {pendingItems.map(item => (
                  <div
                    key={item.id}
                    className="bg-white p-3.5 rounded-lg border border-gray-200 shadow-sm flex items-center justify-between gap-3 hover:shadow-md transition-shadow"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={item.purchased}
                        onChange={() => toggleShoppingItem(item.id)}
                        className="w-4 h-4 accent-[#FF6B00] cursor-pointer shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm text-gray-900 truncate">{item.name}</span>
                          <span className="text-xs font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-700">
                            Qtd: {item.quantity}
                          </span>
                          {item.category && (
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-orange-100 text-orange-700">
                              {item.category}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-xs text-gray-400 mt-1">
                          <span>Adicionado em {item.createdAt}</span>
                          {item.url && (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-blue-600 hover:underline font-medium"
                            >
                              Abrir link ↗
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      {item.price !== null && !isNaN(item.price) && (
                        <span className="text-sm font-bold text-gray-700">
                          {(item.price * (parseFloat(item.quantity) || 1)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                        </span>
                      )}
                      <button
                        onClick={() => deleteShoppingItem(item.id)}
                        className="text-gray-300 hover:text-red-500 font-bold px-1.5 py-1 transition-colors"
                        title="Excluir item"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Lista de Itens Comprados */}
          {purchasedItems.length > 0 && (
            <div className="space-y-3 pt-2">
              <div className="flex justify-between items-center">
                <h2 className="text-xs font-bold uppercase tracking-wider text-gray-400">
                  Comprados ({purchasedItems.length})
                </h2>
                <button
                  onClick={clearPurchasedShoppingItems}
                  className="text-xs text-red-500 font-bold hover:underline"
                >
                  Limpar comprados
                </button>
              </div>
              <div className="space-y-2">
                {purchasedItems.map(item => (
                  <div
                    key={item.id}
                    className="bg-white/70 p-3 rounded-lg border border-gray-100 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={item.purchased}
                        onChange={() => toggleShoppingItem(item.id)}
                        className="w-4 h-4 accent-gray-500 cursor-pointer shrink-0"
                      />
                      <span className="text-sm text-gray-400 line-through truncate">{item.name}</span>
                      <span className="text-xs text-gray-400">({item.quantity})</span>
                    </div>
                    <button
                      onClick={() => deleteShoppingItem(item.id)}
                      className="text-gray-300 hover:text-red-500 font-bold px-1.5 py-1 transition-colors"
                      title="Excluir item"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderHome = () => {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    const sevenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7, 0, 0, 0);

    const parseDateValue = (val) => {
      if (!val) return null;
      if (typeof val === 'number') {
        return val > 1000000000000 ? new Date(val) : null;
      }
      if (typeof val === 'string') {
        if (val.includes('/')) {
          const [datePart, timePart] = val.split(' ');
          const [d, m, y] = datePart.split('/').map(Number);
          if (!d || !m || !y) return null;
          if (timePart) {
            const [hh, mm] = timePart.split(':').map(Number);
            return new Date(y, m - 1, d, hh || 0, mm || 0);
          }
          return new Date(y, m - 1, d, 12, 0);
        }
        if (val.includes('-')) {
          const [y, m, d] = val.split('-').map(Number);
          if (!d || !m || !y) return null;
          return new Date(y, m - 1, d, 0, 0, 0);
        }
      }
      return null;
    };

    const isLast7Days = (dateObj) =>
      dateObj instanceof Date && !isNaN(dateObj) && dateObj >= sevenDaysAgo && dateObj <= now;

    const formatShortDateObj = (dateObj) =>
      `${dateObj.getDate().toString().padStart(2, '0')}/${(dateObj.getMonth() + 1).toString().padStart(2, '0')}`;

    // Métricas de tarefas
    const completedLast7Days = tasks.filter(t => {
      if (t.column !== 'feito') return false;
      const refDate = parseDateValue(t.lastMovedAt) || parseDateValue(t.updatedAt) || parseDateValue(t.createdAt) || parseDateValue(t.id);
      return isLast7Days(refDate);
    }).length;

    const blockedTasksCount = tasks.filter(t => t.column === 'bloqueado').length;
    const todoTasksCount = tasks.filter(t => t.column === 'fazer').length;

    // Próximos 3 eventos
    const monthNamesShort = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const upcomingEvents = [...events]
      .map(e => ({ ...e, parsedDate: parseDateValue(e.date) }))
      .filter(e => e.parsedDate && e.parsedDate >= todayStart)
      .sort((a, b) => a.parsedDate - b.parsedDate)
      .slice(0, 3);

    // Alterações dos últimos 7 dias por aba
    const recentKanban = tasks
      .map(t => ({
        ...t,
        activityDate: parseDateValue(t.updatedAt) || parseDateValue(t.lastMovedAt) || parseDateValue(t.createdAt) || parseDateValue(t.id)
      }))
      .filter(t => isLast7Days(t.activityDate))
      .sort((a, b) => b.activityDate - a.activityDate);

    const recentGantt = [
      ...ganttSteps.map(s => ({
        id: `step-${s.id}`,
        title: s.title,
        detail: `Dias ${s.start} → ${s.end}`,
        color: s.color || '#374151',
        activityDate: parseDateValue(s.updatedAt) || parseDateValue(s.id)
      })),
      ...milestones.map(m => ({
        id: `mile-${m.id}`,
        title: `⚑ ${m.title}`,
        detail: `Milestone • Dia ${m.day}`,
        color: m.color || '#FBBF24',
        activityDate: parseDateValue(m.updatedAt) || parseDateValue(m.id)
      }))
    ]
      .filter(item => isLast7Days(item.activityDate))
      .sort((a, b) => b.activityDate - a.activityDate);

    const recentCalendar = events
      .map(e => ({
        ...e,
        activityDate: parseDateValue(e.updatedAt) || parseDateValue(e.id)
      }))
      .filter(e => isLast7Days(e.activityDate))
      .sort((a, b) => b.activityDate - a.activityDate);

    const recentShopping = shoppingList
      .map(item => ({
        ...item,
        activityDate: parseDateValue(item.updatedAt) || parseDateValue(item.createdAt) || parseDateValue(item.id)
      }))
      .filter(item => isLast7Days(item.activityDate))
      .sort((a, b) => b.activityDate - a.activityDate);

    return (
      <div className="flex-1 flex flex-col h-full bg-gray-50 overflow-hidden">
        {/* Cabeçalho */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 md:px-8 border-b bg-white shadow-sm shrink-0">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-[#1A202C]">Visão Geral</h1>
            <p className="text-xs text-gray-500 mt-0.5">
              Resumo operacional e movimentações dos últimos 7 dias
            </p>
          </div>
          <span className="text-xs font-bold text-gray-500 bg-gray-100 px-3 py-1.5 rounded-full mt-2 sm:mt-0">
            Hoje: {getShortDate()}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6">
          {/* Indicadores Principais */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div
              onClick={() => setActiveTab('kanban')}
              className="bg-white p-5 rounded-lg border border-gray-200 shadow-sm hover:shadow-md transition-shadow cursor-pointer border-l-4 border-l-green-500"
            >
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Concluídas (Últimos 7 dias)
              </span>
              <div className="text-3xl font-black text-gray-900 mt-1">{completedLast7Days}</div>
              <span className="text-xs text-green-600 font-semibold mt-1 inline-block">
                Tarefas finalizadas no Kanban
              </span>
            </div>

            <div
              onClick={() => setActiveTab('kanban')}
              className="bg-white p-5 rounded-lg border border-gray-200 shadow-sm hover:shadow-md transition-shadow cursor-pointer border-l-4 border-l-red-500"
            >
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Tarefas Bloqueadas
              </span>
              <div className="text-3xl font-black text-gray-900 mt-1">{blockedTasksCount}</div>
              <span className="text-xs text-red-600 font-semibold mt-1 inline-block">
                Aguardando desbloqueio
              </span>
            </div>

            <div
              onClick={() => setActiveTab('kanban')}
              className="bg-white p-5 rounded-lg border border-gray-200 shadow-sm hover:shadow-md transition-shadow cursor-pointer border-l-4 border-l-[#FF6B00]"
            >
              <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                Tarefas a Fazer
              </span>
              <div className="text-3xl font-black text-gray-900 mt-1">{todoTasksCount}</div>
              <span className="text-xs text-[#FF6B00] font-semibold mt-1 inline-block">
                Na fila para iniciar
              </span>
            </div>
          </div>

          {/* Próximos 3 Eventos */}
          <div className="bg-white p-5 rounded-lg border border-gray-200 shadow-sm">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-gray-700">
                Próximos 3 Eventos
              </h2>
              <button
                onClick={() => setActiveTab('calendar')}
                className="text-xs font-bold text-[#FF6B00] hover:underline"
              >
                Ver calendário →
              </button>
            </div>

            {upcomingEvents.length === 0 ? (
              <div className="text-sm text-gray-400 py-4 text-center border border-dashed border-gray-200 rounded">
                Nenhum evento futuro agendado.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {upcomingEvents.map(ev => {
                  const diffDays = Math.round((ev.parsedDate - todayStart) / (1000 * 60 * 60 * 24));
                  const statusLabel = diffDays === 0 ? 'Hoje' : diffDays === 1 ? 'Amanhã' : `Em ${diffDays} dias`;
                  return (
                    <div
                      key={ev.id}
                      onClick={() => setActiveTab('calendar')}
                      className="p-3.5 rounded-lg border border-gray-100 bg-gray-50/70 hover:bg-white hover:shadow-md transition-all cursor-pointer flex items-center gap-3.5"
                    >
                      <div
                        className="flex flex-col items-center justify-center w-12 h-12 rounded-md bg-white border-l-4 shadow-sm shrink-0"
                        style={{ borderLeftColor: ev.color || '#3a71ba' }}
                      >
                        <span className="text-[10px] font-bold text-gray-400 uppercase leading-none">
                          {monthNamesShort[ev.parsedDate.getMonth()]}
                        </span>
                        <span
                          className="text-lg font-black leading-none mt-0.5"
                          style={{ color: ev.color || '#3a71ba' }}
                        >
                          {ev.parsedDate.getDate().toString().padStart(2, '0')}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-sm text-gray-900 truncate">{ev.title}</div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[11px] font-bold text-[#FF6B00]">{statusLabel}</span>
                          <span className="text-[10px] text-gray-400 truncate">• {ev.type || 'Evento Normal'}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Alterações nos últimos 7 dias separadas por aba */}
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-gray-700 mb-3">
              Alterações nos Últimos 7 Dias
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
              {/* Coluna Kanban */}
              <div className="bg-[#E5E7EB]/70 rounded-lg p-3.5 border border-gray-200 flex flex-col">
                <div className="flex justify-between items-center mb-3">
                  <button
                    onClick={() => setActiveTab('kanban')}
                    className="font-bold text-xs uppercase tracking-wider text-gray-700 hover:text-[#FF6B00]"
                  >
                    Kanban
                  </button>
                  <span className="text-[11px] font-bold bg-white text-gray-600 px-2 py-0.5 rounded-full">
                    {recentKanban.length}
                  </span>
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {recentKanban.length === 0 ? (
                    <div className="bg-white/70 rounded p-4 text-center text-xs text-gray-400">
                      Sem alterações recentes
                    </div>
                  ) : (
                    recentKanban.map(task => {
                      const proj = projects.find(p => p.id === task.projectId);
                      return (
                        <div
                          key={task.id}
                          onClick={() => setActiveTab('kanban')}
                          className="bg-white p-3 rounded shadow-sm border border-gray-100 cursor-pointer hover:shadow-md transition-shadow"
                        >
                          <div className="flex justify-between items-center gap-1 mb-1">
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">
                              {task.column}
                            </span>
                            <span className="text-[10px] text-gray-400">
                              {formatShortDateObj(task.activityDate)}
                            </span>
                          </div>
                          <div className="font-bold text-xs text-gray-900 leading-snug line-clamp-2">
                            {task.title}
                          </div>
                          {proj && (
                            <div className="flex items-center gap-1.5 mt-1.5">
                              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: proj.color }} />
                              <span className="text-[10px] text-gray-400 truncate">{proj.name}</span>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Coluna Gantt */}
              <div className="bg-[#E5E7EB]/70 rounded-lg p-3.5 border border-gray-200 flex flex-col">
                <div className="flex justify-between items-center mb-3">
                  <button
                    onClick={() => setActiveTab('gantt')}
                    className="font-bold text-xs uppercase tracking-wider text-gray-700 hover:text-[#FF6B00]"
                  >
                    Gantt
                  </button>
                  <span className="text-[11px] font-bold bg-white text-gray-600 px-2 py-0.5 rounded-full">
                    {recentGantt.length}
                  </span>
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {recentGantt.length === 0 ? (
                    <div className="bg-white/70 rounded p-4 text-center text-xs text-gray-400">
                      Sem alterações recentes
                    </div>
                  ) : (
                    recentGantt.map(item => (
                      <div
                        key={item.id}
                        onClick={() => setActiveTab('gantt')}
                        className="bg-white p-3 rounded shadow-sm border border-gray-100 cursor-pointer hover:shadow-md transition-shadow"
                      >
                        <div className="flex justify-between items-center gap-1 mb-1">
                          <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                          <span className="text-[10px] text-gray-400">
                            {formatShortDateObj(item.activityDate)}
                          </span>
                        </div>
                        <div className="font-bold text-xs text-gray-900 leading-snug truncate">
                          {item.title}
                        </div>
                        <div className="text-[10px] text-gray-400 mt-1">{item.detail}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Coluna Calendário */}
              <div className="bg-[#E5E7EB]/70 rounded-lg p-3.5 border border-gray-200 flex flex-col">
                <div className="flex justify-between items-center mb-3">
                  <button
                    onClick={() => setActiveTab('calendar')}
                    className="font-bold text-xs uppercase tracking-wider text-gray-700 hover:text-[#FF6B00]"
                  >
                    Calendário
                  </button>
                  <span className="text-[11px] font-bold bg-white text-gray-600 px-2 py-0.5 rounded-full">
                    {recentCalendar.length}
                  </span>
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {recentCalendar.length === 0 ? (
                    <div className="bg-white/70 rounded p-4 text-center text-xs text-gray-400">
                      Sem alterações recentes
                    </div>
                  ) : (
                    recentCalendar.map(ev => (
                      <div
                        key={ev.id}
                        onClick={() => setActiveTab('calendar')}
                        className="bg-white p-3 rounded shadow-sm border border-gray-100 cursor-pointer hover:shadow-md transition-shadow"
                      >
                        <div className="flex justify-between items-center gap-1 mb-1">
                          <span className="text-[10px] font-bold text-gray-500">
                            Data: {ev.date ? ev.date.split('-').reverse().join('/') : '-'}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {formatShortDateObj(ev.activityDate)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: ev.color || '#3a71ba' }} />
                          <span className="font-bold text-xs text-gray-900 truncate">{ev.title}</span>
                        </div>
                        <div className="text-[10px] text-gray-400 mt-1">{ev.type || 'Evento Normal'}</div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Coluna Compras */}
              <div className="bg-[#E5E7EB]/70 rounded-lg p-3.5 border border-gray-200 flex flex-col">
                <div className="flex justify-between items-center mb-3">
                  <button
                    onClick={() => setActiveTab('shopping')}
                    className="font-bold text-xs uppercase tracking-wider text-gray-700 hover:text-[#FF6B00]"
                  >
                    Compras
                  </button>
                  <span className="text-[11px] font-bold bg-white text-gray-600 px-2 py-0.5 rounded-full">
                    {recentShopping.length}
                  </span>
                </div>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {recentShopping.length === 0 ? (
                    <div className="bg-white/70 rounded p-4 text-center text-xs text-gray-400">
                      Sem alterações recentes
                    </div>
                  ) : (
                    recentShopping.map(item => (
                      <div
                        key={item.id}
                        onClick={() => setActiveTab('shopping')}
                        className="bg-white p-3 rounded shadow-sm border border-gray-100 cursor-pointer hover:shadow-md transition-shadow"
                      >
                        <div className="flex justify-between items-center gap-1 mb-1">
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${item.purchased ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'}`}>
                            {item.purchased ? 'Comprado' : 'A comprar'}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {formatShortDateObj(item.activityDate)}
                          </span>
                        </div>
                        <div className={`font-bold text-xs truncate ${item.purchased ? 'line-through text-gray-400' : 'text-gray-900'}`}>
                          {item.name}
                        </div>
                        <div className="text-[10px] text-gray-400 mt-1">
                          Qtd: {item.quantity}{item.category ? ` • ${item.category}` : ''}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col-reverse md:flex-row h-[100dvh] font-sans bg-gray-100 overflow-hidden text-gray-800 selection:bg-[#FF6B00] selection:text-white">
      {renderSidebar()}
      <div className="flex-1 flex overflow-hidden">
        {activeTab === 'home' && renderHome()}
        {activeTab === 'kanban' && renderKanban()}
        {activeTab === 'gantt' && renderGantt()}
        {activeTab === 'calendar' && renderCalendar()}
        {activeTab === 'shopping' && renderShoppingList()}
      </div>
    </div>
  );
}
