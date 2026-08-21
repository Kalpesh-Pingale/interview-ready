import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Start a quiz · Interview Ready',
    loadComponent: () => import('./features/setup/setup').then((m) => m.Setup),
  },
  {
    path: 'quiz',
    title: 'Quiz in progress · Interview Ready',
    loadComponent: () => import('./features/quiz/quiz').then((m) => m.Quiz),
  },
  {
    path: 'results/:attemptId',
    title: 'Your results · Interview Ready',
    loadComponent: () => import('./features/results/results').then((m) => m.Results),
  },
  {
    path: 'mock-interview',
    title: 'Mock interview · Interview Ready',
    loadComponent: () =>
      import('./features/mock-interview/mock-interview').then((m) => m.MockInterview),
  },
  {
    path: 'scenarios',
    title: 'Scenario practice · Interview Ready',
    loadComponent: () => import('./features/scenarios/scenarios').then((m) => m.Scenarios),
  },
  {
    path: 'history',
    title: 'My history · Interview Ready',
    loadComponent: () => import('./features/history/history').then((m) => m.History),
  },
  {
    path: 'guides',
    title: 'Study guides · Interview Ready',
    loadComponent: () => import('./features/guides/guides').then((m) => m.Guides),
  },
  {
    path: 'account',
    title: 'Account · Interview Ready',
    loadComponent: () => import('./features/account/account').then((m) => m.Account),
  },
  { path: '**', redirectTo: '' },
];
