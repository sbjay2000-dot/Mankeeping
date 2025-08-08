import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Phone, MessageSquare, AlertTriangle, X } from 'lucide-react';

const CrisisButton: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);

  const crisisResources = [
    {
      name: 'National Suicide Prevention Lifeline',
      number: '988',
      description: '24/7 crisis support',
      type: 'phone',
      color: 'bg-red-600 hover:bg-red-700',
    },
    {
      name: 'Crisis Text Line',
      number: 'Text HOME to 741741',
      description: '24/7 crisis support via text',
      type: 'text',
      color: 'bg-blue-600 hover:bg-blue-700',
    },
    {
      name: 'Emergency Services',
      number: '911',
      description: 'For immediate life-threatening emergencies',
      type: 'emergency',
      color: 'bg-red-800 hover:bg-red-900',
    },
  ];

  return (
    <div className="crisis-resources">
      {/* Crisis Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`crisis-button ${isOpen ? 'bg-red-700' : ''}`}
        aria-label="Crisis Resources"
      >
        <AlertTriangle className="w-6 h-6" />
      </button>

      {/* Crisis Panel */}
      {isOpen && (
        <div className="crisis-panel animate-fade-in">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-semibold text-gray-900">
              Crisis Resources
            </h3>
            <button
              onClick={() => setIsOpen(false)}
              className="text-gray-400 hover:text-gray-600"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-3">
            {crisisResources.map((resource) => (
              <div
                key={resource.name}
                className="p-3 rounded-lg border border-gray-200 hover:shadow-md transition-shadow duration-200"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <h4 className="font-medium text-gray-900 text-sm">
                      {resource.name}
                    </h4>
                    <p className="text-gray-600 text-xs mt-1">
                      {resource.description}
                    </p>
                  </div>
                  <div className="ml-3">
                    {resource.type === 'phone' && (
                      <a
                        href={`tel:${resource.number}`}
                        className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium text-white ${resource.color} transition-colors duration-200`}
                      >
                        <Phone className="w-3 h-3 mr-1" />
                        Call
                      </a>
                    )}
                    {resource.type === 'text' && (
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium text-white bg-blue-600">
                        <MessageSquare className="w-3 h-3 mr-1" />
                        Text
                      </span>
                    )}
                    {resource.type === 'emergency' && (
                      <a
                        href={`tel:${resource.number}`}
                        className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium text-white ${resource.color} transition-colors duration-200`}
                      >
                        <AlertTriangle className="w-3 h-3 mr-1" />
                        Emergency
                      </a>
                    )}
                  </div>
                </div>
                <div className="mt-2">
                  <span className="text-sm font-medium text-gray-900">
                    {resource.number}
                  </span>
                </div>
              </div>
            ))}

            <div className="pt-3 border-t border-gray-200">
              <Link
                to="/crisis"
                onClick={() => setIsOpen(false)}
                className="block text-center text-sm text-blue-600 hover:text-blue-700 font-medium"
              >
                View All Crisis Resources →
              </Link>
            </div>
          </div>

          <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
            <p className="text-xs text-yellow-800">
              <strong>Remember:</strong> If you're in immediate danger, call 911 or go to the nearest emergency room.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default CrisisButton; 