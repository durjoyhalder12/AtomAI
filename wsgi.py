"""
PythonAnywhere WSGI configuration reference (v101)
-------------------------------------------------
Paste this into your PythonAnywhere Web tab WSGI file:
    /var/www/atomai_pythonanywhere_com_wsgi.py
"""

import sys

project_home = "/home/AtomAI/AtomAI-Website"
if project_home not in sys.path:
    sys.path.insert(0, project_home)

from app import app as application  # noqa: E402, F401
