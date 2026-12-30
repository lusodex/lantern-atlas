import { mount } from 'svelte';
import '@fontsource-variable/crimson-pro';
import '@fontsource-variable/dm-sans';
import './style.css';
import App from './App.svelte';

mount(App, { target: document.getElementById('app')! });
